import https from 'node:https';
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** HTTPS na interface privada; editor e sinalizador continuam em loopback. */
export async function iniciarAcessoRede({ portaEditor, portaSinalizador = 8766 }: { portaEditor: number; portaSinalizador?: number }) {
  const enderecos = Object.values(networkInterfaces()).flat()
    .filter((item): item is NonNullable<typeof item> => !!item && !item.internal && item.family === 'IPv4')
    .map((item) => item.address);
  const host = process.env.COLAB_REDE_IP || enderecos.find((ip) =>
    /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
  if (!host || process.env.COLAB_REDE === '0') return null;
  const porta = Number(process.env.COLAB_REDE_PORTA || 5243);
  const pasta = fileURLToPath(new URL('./.certificados/', import.meta.url));
  mkdirSync(pasta, { recursive: true, mode: 0o700 });
  const chave = `${pasta}${host}.key`;
  const certificado = `${pasta}${host}.crt`;
  if (!existsSync(chave) || !existsSync(certificado)) {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes',
      '-days', '365', '-subj', '/CN=Artbook rede local',
      '-addext', `subjectAltName=IP:${host},IP:127.0.0.1,DNS:localhost`,
      '-keyout', chave, '-out', certificado], { stdio: 'ignore' });
  }
  const urlEditor = `https://${host}:${porta}/`;
  const config = { urlEditor, urlSinalizacao: `wss://${host}:${porta}/colaboracao`,
    urlSinalizacaoLocal: `ws://127.0.0.1:${portaSinalizador}` };
  const destino = (pedido: http.IncomingMessage) => ({ hostname: '127.0.0.1',
    port: pedido.url!.startsWith('/colaboracao') ? portaSinalizador : portaEditor,
    path: pedido.url!.startsWith('/colaboracao') ? '/' : pedido.url,
    method: pedido.method, headers: pedido.headers });
  const servidor = https.createServer({ key: readFileSync(chave), cert: readFileSync(certificado) }, (pedido, resposta) => {
    const proxy = http.request(destino(pedido), (origem) => {
      resposta.writeHead(origem.statusCode ?? 502, origem.headers);
      origem.pipe(resposta);
    });
    proxy.on('error', () => {
      if (!resposta.headersSent) resposta.writeHead(502);
      resposta.end('Servidor local indisponível.');
    });
    pedido.pipe(proxy);
  });
  servidor.on('upgrade', (pedido, socket, cabecalho) => {
    const proxy = http.request(destino(pedido));
    proxy.on('upgrade', (resposta, remoto, inicio) => {
      const linhas = [`HTTP/1.1 ${resposta.statusCode} ${resposta.statusMessage}`];
      for (let i = 0; i < resposta.rawHeaders.length; i += 2) {
        linhas.push(`${resposta.rawHeaders[i]}: ${resposta.rawHeaders[i + 1]}`);
      }
      socket.write(linhas.join('\r\n') + '\r\n\r\n');
      if (inicio.length) socket.write(inicio);
      if (cabecalho.length) remoto.write(cabecalho);
      socket.on('error', () => remoto.destroy());
      remoto.on('error', () => socket.destroy());
      socket.on('close', () => remoto.destroy());
      remoto.on('close', () => socket.destroy());
      socket.pipe(remoto).pipe(socket);
    });
    proxy.on('error', () => socket.destroy());
    proxy.on('response', () => socket.destroy());
    proxy.end();
  });
  const sockets = new Set<import("node:stream").Duplex>();
  servidor.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(porta, host, () => resolve());
  });
  console.info(`Colaboração na rede: ${urlEditor}`);
  return { config, fechar() {
    servidor.close();
    for (const socket of sockets) socket.destroy();
  } };
}
