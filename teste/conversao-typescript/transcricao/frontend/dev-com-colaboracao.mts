import { ChildProcess } from 'child_process';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const comandoVite = process.argv[2] || 'dev';
if (!['dev', 'preview'].includes(comandoVite)) {
  throw new Error(`Comando Vite não suportado: ${comandoVite}`);
}

const portaSinalizador = Number(process.env.SINALIZADOR_PORTA || 8766);
const urlHealth = `http://127.0.0.1:${portaSinalizador}/health`;
const arquivoSinalizador = fileURLToPath(new URL('../backend/realtime/cola/sinalizador.mjs', import.meta.url));
const arquivoVite = fileURLToPath(new URL('./node_modules/vite/bin/vite.js', import.meta.url));

async function sinalizadorPronto() {
  try {
    const resposta = await fetch(urlHealth, { signal: AbortSignal.timeout(500) });
    return resposta.ok;
  } catch {
    return false;
  }
}

async function aguardarSinalizador(processo: ChildProcess) {
  for (let tentativa = 0; tentativa < 40; tentativa += 1) {
    if (await sinalizadorPronto()) return;
    if (processo.exitCode != null || processo.signalCode != null) {
      throw new Error(`O sinalizador encerrou ao iniciar (porta ${portaSinalizador}).`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`O sinalizador não respondeu em ${urlHealth}.`);
}

let sinalizador: ChildProcess;
let vite: ChildProcess;
let donoSinalizador = false;
let finalizando = false;

async function finalizar() {
  if (finalizando) return;
  finalizando = true;
  if (vite && vite.exitCode == null && vite.signalCode == null) vite.kill('SIGTERM');
  if (donoSinalizador && sinalizador && sinalizador.exitCode == null && sinalizador.signalCode == null) {
    sinalizador.kill('SIGTERM');
  }
}

try {
  if (await sinalizadorPronto()) {
    process.stdout.write(`Colaboração: sinalizador já ativo em ws://127.0.0.1:${portaSinalizador}\n`);
  } else {
    sinalizador = spawn(process.execPath, [arquivoSinalizador, String(portaSinalizador)], { stdio: 'inherit' });
    donoSinalizador = true;
    await aguardarSinalizador(sinalizador);
    process.stdout.write(`Colaboração: sinalizador ativo em ws://127.0.0.1:${portaSinalizador}\n`);
  }

  vite = spawn(process.execPath, [arquivoVite, comandoVite, ...process.argv.slice(3)], { stdio: 'inherit' });
  process.once('SIGINT', finalizar);
  process.once('SIGTERM', finalizar);
  const resultado = await new Promise<{ codigo: number | null; sinal: string | null }>((resolve, reject) => {
    vite.once('error', reject);
    vite.once('exit', (codigo, sinal) => resolve({ codigo, sinal }));
  });
  await finalizar();
  if (resultado.sinal) process.exitCode = 1;
  else process.exitCode = resultado.codigo ?? 1;
} catch (erro) {
  await finalizar();
  process.stderr.write(`Svelte + colaboração: ${erro instanceof Error ? erro.message : String(erro)}\n`);
  process.exitCode = 1;
}
