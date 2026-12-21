//! O `serve.py` sem o servidor: as mesmas rotas `/api/...` que o frontend já chama,
//! atendidas aqui e gravando numa pasta de verdade.
//!
//! O contrato (status, cabeçalhos, mensagens) segue `backend/serve.py`; o formato do
//! arquivo é o de `backend/projeto_ndjson.py`. Cobertos: status, config, projetos
//! (listar, abrir, carimbo, criar, salvar com `If-Match`, renomear, apagar).
//! Imagens: envio, órfãs e `servir_imagem` (para `<img src="imagens/...">`).
//! Fora desta versão: exportar `.zip`, arquivos do agente e nuvem.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use unicode_normalization::UnicodeNormalization;

const FORMATOS: [&str; 2] = ["meutemplate/ndjson/1", "artbook/ndjson/1"];
const ARQUIVO: &str = "projeto.ndjson";

#[derive(Debug, Default)]
pub struct Pedido {
    pub metodo: String,
    /// Caminho com query, como no `fetch`: `/api/projetos?nome=x`.
    pub caminho: String,
    /// Chaves em minúsculas.
    pub cabecalhos: HashMap<String, String>,
    pub corpo: Vec<u8>,
}

/// O pedido como chega do `shim.js` quando o corpo é texto.
#[derive(Deserialize, Debug)]
pub struct PedidoTexto {
    pub metodo: String,
    pub caminho: String,
    #[serde(default)]
    pub cabecalhos: HashMap<String, String>,
    #[serde(default)]
    pub corpo: Option<String>,
}

impl From<PedidoTexto> for Pedido {
    fn from(p: PedidoTexto) -> Self {
        Pedido { metodo: p.metodo, caminho: p.caminho, cabecalhos: p.cabecalhos, corpo: p.corpo.unwrap_or_default().into_bytes() }
    }
}

impl Pedido {
    /// Pedido com corpo binário: método, caminho e cabeçalhos vêm em cabeçalhos do IPC
    /// (`cabecalhos` é um JSON em `encodeURIComponent`, para aguentar qualquer caractere).
    pub fn do_ipc(metodo: &str, caminho: &str, cabecalhos_codificados: &str, corpo: Vec<u8>) -> Result<Pedido, String> {
        let json = decodificar_url(cabecalhos_codificados);
        let cabecalhos: HashMap<String, String> =
            serde_json::from_str(&json).map_err(|e| format!("cabeçalhos inválidos: {e}"))?;
        Ok(Pedido {
            metodo: decodificar_url(metodo),
            caminho: decodificar_url(caminho),
            cabecalhos: cabecalhos.into_iter().map(|(k, v)| (k.to_ascii_lowercase(), v)).collect(),
            corpo,
        })
    }
}

#[derive(Serialize, Debug)]
pub struct Resposta {
    pub status: u16,
    pub cabecalhos: HashMap<String, String>,
    pub corpo: String,
}

fn json_resp(status: u16, valor: Value) -> Resposta {
    let mut cabecalhos = HashMap::new();
    cabecalhos.insert("Content-Type".into(), "application/json; charset=utf-8".into());
    Resposta { status, cabecalhos, corpo: valor.to_string() }
}

fn erro(status: u16, mensagem: &str) -> Resposta {
    json_resp(status, json!({ "erro": mensagem }))
}

fn com_etag(mut r: Resposta, revisao: &str) -> Resposta {
    r.cabecalhos.insert("ETag".into(), format!("\"{revisao}\""));
    r
}

fn decodificar_url(texto: &str) -> String {
    let b = texto.as_bytes();
    let mut saida = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'%' if i + 2 < b.len() => {
                let par = std::str::from_utf8(&b[i + 1..i + 3]).ok().and_then(|h| u8::from_str_radix(h, 16).ok());
                match par {
                    Some(v) => { saida.push(v); i += 3; }
                    None => { saida.push(b'%'); i += 1; }
                }
            }
            b'+' => { saida.push(b' '); i += 1; }
            c => { saida.push(c); i += 1; }
        }
    }
    String::from_utf8_lossy(&saida).into_owned()
}

/// Igual ao `_id_de_nome` do serve.py: sem acento, só `A-Za-z0-9_-`, no máximo 50.
pub fn id_de_nome(nome: &str) -> String {
    let sem_acento: String = nome.nfkd().filter(|c| !('\u{300}'..='\u{36f}').contains(c)).collect();
    let mut saida = String::new();
    let mut sep = false;
    for c in sem_acento.chars() {
        if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
            saida.push(c);
            sep = false;
        } else if !sep {
            saida.push('-');
            sep = true;
        }
    }
    let aparado = saida.trim_matches(|c| c == '-' || c == '_');
    aparado.chars().take(50).collect()
}

/// O id é um nome de pasta: nada de separador, `.` inicial ou vazio.
fn id_seguro(id: &str) -> bool {
    !id.is_empty() && !id.starts_with('.') && !id.contains(['/', '\\', '\0'])
}

pub fn revisao(bytes: &[u8]) -> String {
    let h = Sha256::digest(bytes);
    h.iter().take(8).map(|b| format!("{b:02x}")).collect()
}

pub struct Info {
    pub blocos: usize,
    pub versao: Value,
    pub perfil: Value,
}

/// Valida o NDJSON como o `decodificar` do projeto_ndjson.py.
pub fn validar(bytes: &[u8]) -> Result<Info, String> {
    let texto = std::str::from_utf8(bytes).map_err(|e| e.to_string())?;
    let mut linhas = texto.lines().filter(|l| !l.trim().is_empty());
    let primeira = linhas.next().ok_or("arquivo NDJSON vazio")?;
    let cab: Value = serde_json::from_str(primeira).map_err(|e| format!("linha 1 inválida: {e}"))?;
    let formato = cab.get("f").and_then(Value::as_str);
    if !cab.is_object() || !formato.is_some_and(|f| FORMATOS.contains(&f)) {
        return Err("cabeçalho meutemplate/ndjson/1 ou artbook/ndjson/1 ausente".into());
    }
    let mut blocos = 0;
    for (n, linha) in linhas.enumerate() {
        let r: Value = serde_json::from_str(linha).map_err(|e| format!("linha {} inválida: {e}", n + 2))?;
        let ok = r.get("i").is_some_and(Value::is_string)
            && r.get("T").is_some_and(Value::is_string)
            && r.get("d").is_some();
        if !ok {
            return Err(format!("linha {}: registro de bloco inválido", n + 2));
        }
        blocos += 1;
    }
    let perfil = cab.get("p").and_then(|p| p.get("id")).cloned().unwrap_or(Value::Null);
    Ok(Info { blocos, versao: cab.get("v").cloned().unwrap_or(Value::Null), perfil })
}

/// Grava num temporário da mesma pasta e troca: o arquivo nunca fica pela metade.
fn gravar_atomico(destino: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let pasta = destino.parent().unwrap_or(Path::new("."));
    let tmp = pasta.join(format!(".{}.{}.tmp", destino.file_name().unwrap().to_string_lossy(), std::process::id()));
    {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    fs::rename(&tmp, destino).inspect_err(|_| { let _ = fs::remove_file(&tmp); })
}

fn ler_com_revisao(pasta: &Path) -> Option<(Vec<u8>, String)> {
    let bytes = fs::read(pasta.join(ARQUIVO)).ok()?;
    validar(&bytes).ok()?;
    let rev = revisao(&bytes);
    Some((bytes, rev))
}

fn carimbo(pasta: &Path) -> Option<String> {
    let m = fs::metadata(pasta.join(ARQUIVO)).ok()?;
    let ns = m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_nanos();
    #[cfg(unix)]
    let ino = { use std::os::unix::fs::MetadataExt; m.ino() };
    #[cfg(not(unix))]
    let ino = 0u64;
    Some(format!("{ns}-{}-{ino}", m.len()))
}

fn eh_tipo(p: &Pedido, prefixo: &str) -> bool {
    p.cabecalhos.get("content-type").is_some_and(|c| c.starts_with(prefixo))
}

/// Atende um pedido. `raiz` é a pasta dos projetos (cada projeto, uma subpasta).
pub fn tratar(raiz: &Path, p: &Pedido) -> Resposta {
    let (caminho, query) = p.caminho.split_once('?').unwrap_or((&p.caminho, ""));
    let metodo = p.metodo.to_ascii_uppercase();
    let partes: Vec<&str> = caminho.split('/').collect(); // ["", "api", ...]

    if caminho.starts_with("/api/cloud/v1/") {
        return erro(403, "Contas e pagamentos não estão disponíveis no modo self-host.");
    }
    match (metodo.as_str(), caminho) {
        ("GET", "/api/status") => {
            return json_resp(200, json!({ "upload": true, "projetos": true, "pasta": raiz.to_string_lossy() }));
        }
        ("GET", "/api/config") => {
            return json_resp(200, json!({
                "sinalizadorWsUrl": "", "iceServers": [], "mode": "self-host", "enterpriseUrl": ""
            }));
        }
        ("GET", "/api/projetos") => return listar(raiz),
        ("POST", "/api/projetos") => return criar(raiz, p, query),
        ("POST", "/api/imagens") => return enviar_imagem(raiz, p),
        ("GET", "/api/imagens/orfas") => return listar_orfas_resp(raiz),
        ("POST", "/api/imagens/limpar-orfas") => return limpar_orfas(raiz, p),
        ("POST", "/api/exportar") => {
            return erro(501, "Ainda não disponível no app desktop.");
        }
        _ => {}
    }

    if partes.len() >= 4 && partes[1] == "api" && partes[2] == "projetos" {
        let id = decodificar_url(partes[3]);
        let sufixo = partes.get(4).copied();
        if partes.len() > 5 || id.is_empty() {
            return erro(404, "Destino não encontrado.");
        }
        let pasta = raiz.join(&id);
        let existe = id_seguro(&id) && pasta.is_dir();
        return match (metodo.as_str(), sufixo) {
            ("GET", None) => abrir(&pasta, existe),
            ("GET", Some("carimbo")) => match existe.then(|| carimbo(&pasta)).flatten() {
                Some(c) => json_resp(200, json!({ "carimbo": c })),
                None => erro(404, "Projeto não encontrado"),
            },
            ("PUT", None) => salvar(raiz, &pasta, existe, p),
            ("DELETE", None) => apagar(raiz, &pasta, existe, query),
            ("POST", Some("renomear")) => renomear(raiz, &pasta, existe, p),
            ("POST", Some("agente")) => erro(501, "Ainda não disponível no app desktop."),
            _ => erro(404, "Destino não encontrado."),
        };
    }
    erro(404, "Destino não encontrado.")
}

fn listar(raiz: &Path) -> Resposta {
    let mut itens = Vec::new();
    if let Ok(entradas) = fs::read_dir(raiz) {
        for e in entradas.flatten() {
            let nome = e.file_name().to_string_lossy().into_owned();
            if !e.path().is_dir() || !id_seguro(&nome) { continue; }
            let Some((bytes, _)) = ler_com_revisao(&e.path()) else { continue };
            let Ok(info) = validar(&bytes) else { continue };
            let mod_s = fs::metadata(e.path().join(ARQUIVO)).ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs_f64()).unwrap_or(0.0);
            itens.push(json!({
                "id": nome, "nome": nome, "modificado": mod_s,
                "versao": info.versao, "blocos": info.blocos, "perfil": info.perfil,
            }));
        }
    }
    json_resp(200, json!({ "projetos": itens }))
}

fn abrir(pasta: &Path, existe: bool) -> Resposta {
    let Some((bytes, rev)) = existe.then(|| ler_com_revisao(pasta)).flatten() else {
        return erro(404, "Projeto não encontrado");
    };
    let mut r = Resposta { status: 200, cabecalhos: HashMap::new(), corpo: String::from_utf8_lossy(&bytes).into_owned() };
    r.cabecalhos.insert("Content-Type".into(), "application/x-ndjson; charset=utf-8".into());
    com_etag(r, &rev)
}

fn criar(raiz: &Path, p: &Pedido, query: &str) -> Resposta {
    if !eh_tipo(p, "application/x-ndjson") {
        return erro(400, "Envie o projeto no formato NDJSON.");
    }
    let bruto = p.corpo.clone();
    if validar(&bruto).is_err() {
        return erro(400, "Envie o projeto no formato NDJSON.");
    }
    let nome = query.split('&').find_map(|kv| kv.strip_prefix("nome=")).map(decodificar_url).unwrap_or_default();
    let id = id_de_nome(&nome);
    if !id_seguro(&id) {
        return erro(400, "Use ao menos uma letra ou número no nome.");
    }
    if fs::create_dir_all(raiz).is_err() {
        return erro(500, "Não foi possível criar a pasta de projetos.");
    }
    let destino = raiz.join(&id);
    if destino.exists() {
        return erro(409, &format!("Já existe um projeto chamado \"{id}\"."));
    }
    // A pasta visível só aparece com o documento já gravado.
    let tmp = raiz.join(format!(".importando-{}-{}", std::process::id(), id));
    let _ = fs::remove_dir_all(&tmp);
    let mut faltando = Vec::new();
    let feito = fs::create_dir(&tmp)
        .and_then(|_| gravar_atomico(&tmp.join(ARQUIVO), &bruto))
        .and_then(|_| { faltando = trazer_imagens(raiz, &tmp, &bruto)?; Ok(()) })
        .and_then(|_| fs::rename(&tmp, &destino));
    if let Err(e) = feito {
        let _ = fs::remove_dir_all(&tmp);
        return erro(500, &format!("Não foi possível concluir a criação do projeto: {e}"));
    }
    json_resp(201, json!({ "id": id, "revisao": revisao(&bruto), "imagensFaltando": faltando }))
}

fn salvar(raiz: &Path, pasta: &Path, existe: bool, p: &Pedido) -> Resposta {
    if !existe {
        return erro(404, "Projeto não encontrado");
    }
    if !eh_tipo(p, "application/x-ndjson") {
        return erro(400, "Envie o projeto no formato NDJSON.");
    }
    let bruto = p.corpo.clone();
    if validar(&bruto).is_err() {
        return erro(400, "Envie o projeto no formato NDJSON.");
    }
    // If-Match: se o arquivo mudou por fora desde que o editor o abriu, não sobrescreve.
    let esperada = p.cabecalhos.get("if-match").map(|s| s.trim_matches('"').to_string()).unwrap_or_default();
    if let Some((_, atual)) = ler_com_revisao(pasta) {
        if !esperada.is_empty() && atual != esperada {
            return json_resp(409, json!({ "erro": "O arquivo foi alterado fora deste editor.", "conflito": true }));
        }
    }
    let arq = pasta.join(ARQUIVO);
    let mut faltando = Vec::new();
    let feito = (|| {
        if arq.exists() {
            fs::copy(&arq, pasta.join(format!("{ARQUIVO}.backup")))?;
        }
        gravar_atomico(&arq, &bruto)?;
        faltando = trazer_imagens(raiz, pasta, &bruto)?;
        Ok::<(), std::io::Error>(())
    })();
    if let Err(e) = feito {
        return erro(500, &format!("Erro ao salvar projeto: {e}"));
    }
    let rev = revisao(&bruto);
    com_etag(json_resp(200, json!({ "salvo": true, "revisao": rev, "imagensFaltando": faltando })), &rev)
}

fn apagar(raiz: &Path, pasta: &Path, existe: bool, query: &str) -> Resposta {
    if !existe {
        return erro(404, "Projeto não encontrado");
    }
    // ?manter-imagens=1: o editor segue mostrando este documento; as imagens dele
    // voltam para a espera, para um próximo "salvar como" achá-las.
    if query.split('&').any(|kv| kv == "manter-imagens=1") {
        if let Ok(entradas) = fs::read_dir(pasta.join("imagens")) {
            for e in entradas.flatten() {
                let destino = pasta_espera(raiz).join(e.file_name());
                if e.path().is_file() && !destino.exists() {
                    let _ = copiar_atomico(&e.path(), &destino);
                }
            }
        }
    }
    match fs::remove_dir_all(pasta) {
        Ok(_) => json_resp(200, json!({ "deletado": true })),
        Err(e) => erro(500, &format!("Erro ao deletar projeto: {e}")),
    }
}

fn renomear(raiz: &Path, origem: &Path, existe: bool, p: &Pedido) -> Resposta {
    if !existe {
        return erro(404, "Projeto não encontrado");
    }
    let dados: Option<Value> = eh_tipo(p, "application/json")
        .then(|| serde_json::from_slice(&p.corpo).ok()).flatten();
    let Some(dados) = dados.filter(Value::is_object) else {
        return erro(400, "Pedido inválido.");
    };
    let novo = id_de_nome(dados.get("nome").and_then(Value::as_str).unwrap_or(""));
    if !id_seguro(&novo) {
        return erro(400, "Use ao menos uma letra ou número no nome.");
    }
    let destino: PathBuf = raiz.join(&novo);
    if destino == origem {
        return json_resp(200, json!({ "id": novo }));
    }
    if destino.exists() {
        return erro(409, &format!("Já existe um projeto chamado \"{novo}\"."));
    }
    match fs::rename(origem, &destino) {
        Ok(_) => json_resp(200, json!({ "id": novo })),
        Err(e) => erro(500, &format!("Erro ao renomear: {e}")),
    }
}

// ---------------------------------------------------------------- imagens

const LIMITE_IMAGEM: usize = 40 * 1024 * 1024;

/// Onde ficam as imagens enviadas antes de o projeto existir: `<dados>/imagens`,
/// ao lado de `<dados>/projetos` (como o `IMAGENS_SEM_PROJETO` do serve.py).
fn pasta_espera(raiz: &Path) -> PathBuf {
    raiz.parent().unwrap_or(raiz).join("imagens")
}

/// `imagens/<nome>` → `<nome>`, com a regra do `NOME_IMAGEM` do serve.py.
pub fn nome_de_imagem(valor: &str) -> Option<&str> {
    let nome = valor.trim().strip_prefix("imagens/")?;
    let mut cs = nome.chars();
    let ok = cs.next().is_some_and(|c| c.is_ascii_alphanumeric())
        && cs.all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'));
    ok.then_some(nome)
}

fn imagens_em_valor(v: &Value, saida: &mut std::collections::BTreeSet<String>) {
    match v {
        Value::String(s) => { if let Some(n) = nome_de_imagem(s) { saida.insert(n.to_string()); } }
        Value::Array(a) => a.iter().for_each(|x| imagens_em_valor(x, saida)),
        Value::Object(o) => o.values().for_each(|x| imagens_em_valor(x, saida)),
        _ => {}
    }
}

/// Nomes de `imagens/<nome>` em qualquer campo do projeto (NDJSON).
pub fn imagens_usadas(ndjson: &[u8]) -> std::collections::BTreeSet<String> {
    let mut saida = std::collections::BTreeSet::new();
    for linha in String::from_utf8_lossy(ndjson).lines() {
        if let Ok(v) = serde_json::from_str::<Value>(linha) { imagens_em_valor(&v, &mut saida); }
    }
    saida
}

fn pastas_de_projetos(raiz: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(raiz).into_iter().flatten().flatten()
        .filter(|e| e.path().is_dir() && id_seguro(&e.file_name().to_string_lossy()))
        .map(|e| e.path()).collect();
    v.sort();
    v
}

/// Arquivo de `imagens/<nome>`: no projeto dado, na espera ou em qualquer projeto.
pub fn achar_imagem(raiz: &Path, nome: &str, projeto: Option<&Path>) -> Option<PathBuf> {
    nome_de_imagem(&format!("imagens/{nome}"))?;
    let mut candidatos: Vec<PathBuf> = projeto.map(|p| p.join("imagens").join(nome)).into_iter().collect();
    candidatos.push(pasta_espera(raiz).join(nome));
    candidatos.extend(pastas_de_projetos(raiz).into_iter().map(|p| p.join("imagens").join(nome)));
    candidatos.into_iter().find(|c| c.is_file())
}

fn copiar_atomico(origem: &Path, destino: &Path) -> std::io::Result<()> {
    let pasta = destino.parent().unwrap_or(Path::new("."));
    fs::create_dir_all(pasta)?;
    let tmp = pasta.join(format!(".{}.{}.tmp", destino.file_name().unwrap().to_string_lossy(), std::process::id()));
    fs::copy(origem, &tmp).and_then(|_| fs::rename(&tmp, destino)).inspect_err(|_| { let _ = fs::remove_file(&tmp); })
}

/// Copia para `<projeto>/imagens/` as imagens que o projeto usa e ainda não estão lá.
/// Devolve as que não achou em lugar nenhum.
fn trazer_imagens(raiz: &Path, projeto: &Path, ndjson: &[u8]) -> std::io::Result<Vec<String>> {
    let mut faltando = Vec::new();
    for nome in imagens_usadas(ndjson) {
        let destino = projeto.join("imagens").join(&nome);
        if destino.is_file() { continue; }
        match achar_imagem(raiz, &nome, None) {
            Some(origem) => copiar_atomico(&origem, &destino)?,
            None => faltando.push(nome),
        }
    }
    Ok(faltando)
}

fn hex(bytes: &[u8]) -> String { bytes.iter().map(|b| format!("{b:02x}")).collect() }

fn enviar_imagem(raiz: &Path, p: &Pedido) -> Resposta {
    // O cabeçalho próprio é herança do serve.py (impedia formulário de outra página).
    if p.cabecalhos.get("x-artbook-upload").map(String::as_str) != Some("1") {
        return erro(403, "Envio não autorizado.");
    }
    let corpo = &p.corpo;
    if corpo.is_empty() || corpo.len() > LIMITE_IMAGEM {
        return erro(413, "A imagem deve ter no máximo 40 MB.");
    }
    let extensao = if corpo.starts_with(b"\x89PNG\r\n\x1a\n") { "png" }
        else if corpo.starts_with(b"\xff\xd8\xff") { "jpg" }
        else { return erro(415, "Escolha uma imagem PNG ou JPEG."); };
    // Com projeto aberto, a imagem vai para dentro dele; sem, para a espera.
    let id = p.cabecalhos.get("x-artbook-projeto").map(String::as_str).unwrap_or("");
    let proj = raiz.join(id);
    let pasta = if id_seguro(id) && proj.is_dir() { proj.join("imagens") } else { pasta_espera(raiz) };
    let nome = format!("{}.{extensao}", hex(&Sha256::digest(corpo)[..12]));
    let destino = pasta.join(&nome);
    if !destino.exists() {
        let feito = fs::create_dir_all(&pasta).and_then(|_| gravar_atomico(&destino, corpo));
        if let Err(e) = feito {
            return erro(500, &format!("Não foi possível salvar a imagem: {e}"));
        }
    }
    json_resp(201, json!({ "url": format!("imagens/{nome}") }))
}

struct Orfa { nome: String, caminho: String, bytes: u64, modificado: f64, origem: String, arquivo: PathBuf }

fn listar_orfas(raiz: &Path) -> Vec<Orfa> {
    let mut usadas = std::collections::BTreeSet::new();
    for pasta in pastas_de_projetos(raiz) {
        if let Ok(b) = fs::read(pasta.join(ARQUIVO)) { usadas.extend(imagens_usadas(&b)); }
    }
    let mut orfas = Vec::new();
    let mut varrer = |dir: PathBuf, prefixo: String, origem: String| {
        let mut itens: Vec<_> = fs::read_dir(&dir).into_iter().flatten().flatten().collect();
        itens.sort_by_key(|e| e.file_name());
        for e in itens {
            let nome = e.file_name().to_string_lossy().into_owned();
            let Ok(m) = e.metadata() else { continue };
            if !m.is_file() || usadas.contains(&nome) { continue; }
            let modificado = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs_f64()).unwrap_or(0.0);
            orfas.push(Orfa { caminho: format!("{prefixo}{nome}"), nome, bytes: m.len(), modificado, origem: origem.clone(), arquivo: e.path() });
        }
    };
    varrer(pasta_espera(raiz), "imagens/".into(), "espera".into());
    for pasta in pastas_de_projetos(raiz) {
        let id = pasta.file_name().unwrap().to_string_lossy().into_owned();
        varrer(pasta.join("imagens"), format!("projetos/{id}/imagens/"), format!("projeto:{id}"));
    }
    orfas
}

fn listar_orfas_resp(raiz: &Path) -> Resposta {
    let orfas = listar_orfas(raiz);
    let total: u64 = orfas.iter().map(|o| o.bytes).sum();
    let itens: Vec<Value> = orfas.iter().map(|o| json!({
        "nome": o.nome, "caminho": o.caminho, "bytes": o.bytes, "modificado": o.modificado, "origem": o.origem,
    })).collect();
    json_resp(200, json!({ "orfas": itens, "totalBytes": total, "totalOrfas": orfas.len() }))
}

fn limpar_orfas(raiz: &Path, p: &Pedido) -> Resposta {
    if p.cabecalhos.get("x-artbook-upload").map(String::as_str) != Some("1") {
        return erro(403, "Ação não autorizada.");
    }
    let (mut removidas, mut liberados) = (Vec::new(), 0u64);
    for o in listar_orfas(raiz) {
        if fs::remove_file(&o.arquivo).is_ok() { liberados += o.bytes; removidas.push(o.caminho); }
    }
    json_resp(200, json!({ "totalRemovidas": removidas.len(), "removidas": removidas, "bytesLiberados": liberados }))
}

/// Resposta para `GET /imagens/<nome>` (o `<img src="imagens/...">` do documento):
/// bytes e tipo, ou `None` se não existe em lugar nenhum.
pub fn servir_imagem(raiz: &Path, caminho_url: &str) -> Option<(Vec<u8>, &'static str)> {
    let nome = decodificar_url(caminho_url.strip_prefix('/')?.strip_prefix("imagens/")?);
    let arquivo = achar_imagem(raiz, &nome, None)?;
    let tipo = match arquivo.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "gif" => "image/gif",
        "webp" => "image/webp", "svg" => "image/svg+xml", "avif" => "image/avif",
        _ => "application/octet-stream",
    };
    Some((fs::read(arquivo).ok()?, tipo))
}

#[cfg(test)]
mod testes {
    use super::*;

    const CAB: &str = r#"{"f":"meutemplate/ndjson/1","v":3,"l":false,"n":false,"p":{"id":"abnt"}}"#;

    fn ndjson(blocos: usize) -> String {
        let mut s = format!("{CAB}\n");
        for i in 0..blocos {
            s += &format!("{{\"i\":\"b{i}\",\"T\":\"p\",\"d\":{{\"texto\":\"olá {i}\"}}}}\n");
        }
        s
    }

    fn pedido(metodo: &str, caminho: &str, tipo: Option<&str>, corpo: Option<String>) -> Pedido {
        let mut cabecalhos = HashMap::new();
        if let Some(t) = tipo { cabecalhos.insert("content-type".into(), t.into()); }
        Pedido { metodo: metodo.into(), caminho: caminho.into(), cabecalhos, corpo: corpo.unwrap_or_default().into_bytes() }
    }

    fn json_de(r: &Resposta) -> Value { serde_json::from_str(&r.corpo).unwrap() }

    #[test]
    fn id_de_nome_igual_ao_python() {
        assert_eq!(id_de_nome("Física Quântica 1"), "Fisica-Quantica-1");
        assert_eq!(id_de_nome("  --TCC__final--  "), "TCC__final");
        assert_eq!(id_de_nome("???"), "");
        assert_eq!(id_de_nome(&"a".repeat(80)).len(), 50);
    }

    #[test]
    fn revisao_tem_16_hex() {
        assert_eq!(revisao(b"abc"), "ba7816bf8f01cfea"); // sha256("abc")[:16]
    }

    #[test]
    fn ciclo_completo() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path().join("projetos"); // ainda não existe: o criar cria

        assert_eq!(json_de(&tratar(&raiz, &pedido("GET", "/api/projetos", None, None)))["projetos"].as_array().unwrap().len(), 0);

        let r = tratar(&raiz, &pedido("POST", "/api/projetos?nome=Meu%20TCC%20%C3%A1", Some("application/x-ndjson"), Some(ndjson(2))));
        assert_eq!(r.status, 201, "{}", r.corpo);
        assert_eq!(json_de(&r)["id"], "Meu-TCC-a");
        let rev1 = json_de(&r)["revisao"].as_str().unwrap().to_string();

        // duplicado
        let r = tratar(&raiz, &pedido("POST", "/api/projetos?nome=Meu+TCC+a", Some("application/x-ndjson"), Some(ndjson(1))));
        assert_eq!(r.status, 409);

        // listar
        let l = json_de(&tratar(&raiz, &pedido("GET", "/api/projetos", None, None)));
        let item = &l["projetos"][0];
        assert_eq!((item["id"].as_str(), item["blocos"].as_u64(), item["perfil"].as_str(), item["versao"].as_u64()),
                   (Some("Meu-TCC-a"), Some(2), Some("abnt"), Some(3)));

        // abrir: mesmos bytes, ETag = revisão
        let r = tratar(&raiz, &pedido("GET", "/api/projetos/Meu-TCC-a", None, None));
        assert_eq!(r.status, 200);
        assert_eq!(r.corpo, ndjson(2));
        assert_eq!(r.cabecalhos["ETag"], format!("\"{rev1}\""));
        assert!(r.cabecalhos["Content-Type"].starts_with("application/x-ndjson"));

        // salvar com a revisão certa
        let mut p = pedido("PUT", "/api/projetos/Meu-TCC-a", Some("application/x-ndjson"), Some(ndjson(5)));
        p.cabecalhos.insert("if-match".into(), format!("\"{rev1}\""));
        let r = tratar(&raiz, &p);
        assert_eq!(r.status, 200, "{}", r.corpo);
        let rev2 = json_de(&r)["revisao"].as_str().unwrap().to_string();
        assert_ne!(rev1, rev2);
        assert!(raiz.join("Meu-TCC-a/projeto.ndjson.backup").exists());
        assert_eq!(fs::read_to_string(raiz.join("Meu-TCC-a/projeto.ndjson.backup")).unwrap(), ndjson(2));

        // salvar com revisão velha: conflito, e o arquivo não muda
        let mut p = pedido("PUT", "/api/projetos/Meu-TCC-a", Some("application/x-ndjson"), Some(ndjson(9)));
        p.cabecalhos.insert("if-match".into(), format!("\"{rev1}\""));
        let r = tratar(&raiz, &p);
        assert_eq!(r.status, 409);
        assert_eq!(json_de(&r)["conflito"], true);
        assert_eq!(fs::read_to_string(raiz.join("Meu-TCC-a/projeto.ndjson")).unwrap(), ndjson(5));

        // carimbo
        let r = tratar(&raiz, &pedido("GET", "/api/projetos/Meu-TCC-a/carimbo", None, None));
        assert_eq!(r.status, 200);
        assert!(json_de(&r)["carimbo"].as_str().unwrap().split('-').count() == 3);

        // renomear
        let r = tratar(&raiz, &pedido("POST", "/api/projetos/Meu-TCC-a/renomear", Some("application/json"), Some(r#"{"nome":"TCC Final"}"#.into())));
        assert_eq!((r.status, json_de(&r)["id"].as_str().map(String::from)), (200, Some("TCC-Final".into())));
        assert!(raiz.join("TCC-Final").is_dir() && !raiz.join("Meu-TCC-a").exists());

        // apagar
        assert_eq!(tratar(&raiz, &pedido("DELETE", "/api/projetos/TCC-Final", None, None)).status, 200);
        assert_eq!(tratar(&raiz, &pedido("DELETE", "/api/projetos/TCC-Final", None, None)).status, 404);
        assert_eq!(tratar(&raiz, &pedido("GET", "/api/projetos/TCC-Final", None, None)).status, 404);
    }

    #[test]
    fn rejeita_o_que_o_serve_py_rejeita() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path();
        let ruim = |corpo: &str| tratar(raiz, &pedido("POST", "/api/projetos?nome=x", Some("application/x-ndjson"), Some(corpo.into()))).status;
        assert_eq!(ruim(""), 400);
        assert_eq!(ruim("{\"f\":\"outro\"}\n"), 400);
        assert_eq!(ruim(&format!("{CAB}\n{{\"i\":1,\"T\":\"p\",\"d\":{{}}}}\n")), 400); // i não é string
        assert_eq!(ruim(&format!("{CAB}\n{{\"i\":\"a\",\"T\":\"p\"}}\n")), 400);        // sem d
        // JSON antigo / tipo errado
        assert_eq!(tratar(raiz, &pedido("POST", "/api/projetos?nome=x", Some("application/json"), Some(ndjson(1)))).status, 400);
        // nome sem letra
        assert_eq!(tratar(raiz, &pedido("POST", "/api/projetos?nome=%3F%3F", Some("application/x-ndjson"), Some(ndjson(1)))).status, 400);
        // renomear com corpo que não é JSON
        tratar(raiz, &pedido("POST", "/api/projetos?nome=a", Some("application/x-ndjson"), Some(ndjson(1))));
        assert_eq!(tratar(raiz, &pedido("POST", "/api/projetos/a/renomear", Some("application/json"), Some("nao".into()))).status, 400);
    }

    #[test]
    fn nao_sai_da_pasta_de_projetos() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path().join("p");
        fs::create_dir_all(&raiz).unwrap();
        fs::create_dir_all(t.path().join("segredo")).unwrap();
        fs::write(t.path().join("segredo/projeto.ndjson"), ndjson(1)).unwrap();
        for caminho in ["/api/projetos/..%2Fsegredo", "/api/projetos/%2e%2e%2fsegredo", "/api/projetos/..", "/api/projetos/.oculto"] {
            assert_eq!(tratar(&raiz, &pedido("GET", caminho, None, None)).status, 404, "{caminho}");
            assert_eq!(tratar(&raiz, &pedido("DELETE", caminho, None, None)).status, 404, "{caminho}");
        }
        assert!(t.path().join("segredo/projeto.ndjson").exists());
        // renomear para fora
        tratar(&raiz, &pedido("POST", "/api/projetos?nome=a", Some("application/x-ndjson"), Some(ndjson(1))));
        let r = tratar(&raiz, &pedido("POST", "/api/projetos/a/renomear", Some("application/json"), Some(r#"{"nome":"../fora"}"#.into())));
        assert_eq!(json_de(&r)["id"], "fora");
        assert!(raiz.join("fora").is_dir());
    }

    #[test]
    fn status_config_e_rotas_fora_do_escopo() {
        let t = tempfile::tempdir().unwrap();
        let r = json_de(&tratar(t.path(), &pedido("GET", "/api/status", None, None)));
        assert_eq!((r["projetos"].as_bool(), r["upload"].as_bool()), (Some(true), Some(true)));
        assert_eq!(r["pasta"].as_str().unwrap(), t.path().to_string_lossy());
        assert_eq!(json_de(&tratar(t.path(), &pedido("GET", "/api/config", None, None)))["mode"], "self-host");
        assert_eq!(tratar(t.path(), &pedido("GET", "/api/cloud/v1/x", None, None)).status, 403);
        assert_eq!(tratar(t.path(), &pedido("POST", "/api/exportar", None, None)).status, 501);
        assert_eq!(tratar(t.path(), &pedido("POST", "/api/imagens", None, None)).status, 403); // sem o cabeçalho
        assert_eq!(tratar(t.path(), &pedido("GET", "/api/nada", None, None)).status, 404);
    }

    #[test]
    fn ignora_pastas_sem_projeto_valido_na_lista() {
        let t = tempfile::tempdir().unwrap();
        fs::create_dir_all(t.path().join("vazia")).unwrap();
        fs::create_dir_all(t.path().join("quebrada")).unwrap();
        fs::write(t.path().join("quebrada/projeto.ndjson"), "lixo").unwrap();
        fs::create_dir_all(t.path().join(".importando-1-x")).unwrap();
        let l = json_de(&tratar(t.path(), &pedido("GET", "/api/projetos", None, None)));
        assert_eq!(l["projetos"].as_array().unwrap().len(), 0);
    }

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDRfake-conteudo";

    fn envio(corpo: &[u8], projeto: Option<&str>, autorizado: bool) -> Pedido {
        let mut cabecalhos = HashMap::new();
        if autorizado { cabecalhos.insert("x-artbook-upload".into(), "1".into()); }
        cabecalhos.insert("x-artbook-projeto".into(), projeto.unwrap_or("").into());
        Pedido { metodo: "POST".into(), caminho: "/api/imagens".into(), cabecalhos, corpo: corpo.to_vec() }
    }

    #[test]
    fn nome_de_imagem_igual_ao_python() {
        assert_eq!(nome_de_imagem("imagens/abc123.png"), Some("abc123.png"));
        assert_eq!(nome_de_imagem("  imagens/a-b_c.d.jpg "), Some("a-b_c.d.jpg"));
        for ruim in ["imagens/", "imagens/.oculta", "imagens/../x", "imagens/a/b.png", "outra/a.png", "imagens/a b.png", "imagens/-a.png"] {
            assert_eq!(nome_de_imagem(ruim), None, "{ruim}");
        }
    }

    #[test]
    fn envio_de_imagem_valida_e_grava() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path().join("projetos");
        fs::create_dir_all(&raiz).unwrap();

        assert_eq!(tratar(&raiz, &envio(PNG, None, false)).status, 403);
        assert_eq!(tratar(&raiz, &envio(b"", None, true)).status, 413);
        assert_eq!(tratar(&raiz, &envio(b"GIF89a....", None, true)).status, 415);
        assert_eq!(tratar(&raiz, &envio(&vec![0x89; LIMITE_IMAGEM + 1], None, true)).status, 413);

        // sem projeto: vai para a espera
        let r = tratar(&raiz, &envio(PNG, None, true));
        assert_eq!(r.status, 201, "{}", r.corpo);
        let url = json_de(&r)["url"].as_str().unwrap().to_string();
        assert!(url.starts_with("imagens/") && url.ends_with(".png") && url.len() == "imagens/".len() + 24 + 4);
        assert_eq!(fs::read(t.path().join(&url)).unwrap(), PNG);
        // o mesmo conteúdo dá o mesmo nome
        assert_eq!(json_de(&tratar(&raiz, &envio(PNG, None, true)))["url"].as_str().unwrap(), url);

        // JPEG, com projeto aberto: vai para dentro dele
        tratar(&raiz, &pedido("POST", "/api/projetos?nome=a", Some("application/x-ndjson"), Some(ndjson(1))));
        let jpg = b"\xff\xd8\xff\xe0jpeg";
        let url2 = json_de(&tratar(&raiz, &envio(jpg, Some("a"), true)))["url"].as_str().unwrap().to_string();
        assert!(url2.ends_with(".jpg"));
        assert!(raiz.join("a").join(&url2).is_file());
        // id de projeto fora da pasta não vale: cai na espera
        let url3 = json_de(&tratar(&raiz, &envio(b"\xff\xd8\xffoutro", Some("../.."), true)))["url"].as_str().unwrap().to_string();
        assert!(t.path().join(&url3).is_file());
    }

    #[test]
    fn salvar_traz_as_imagens_da_espera_para_o_projeto() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path().join("projetos");
        let url = json_de(&tratar(&raiz, &envio(PNG, None, true)))["url"].as_str().unwrap().to_string();
        let com_figura = |nome: &str| format!("{CAB}\n{{\"i\":\"f\",\"T\":\"f\",\"d\":{{\"imagem\":\"{nome}\",\"legenda\":\"x\"}}}}\n");

        // criar já com a imagem: ela é copiada, a que não existe é avisada
        let corpo = format!("{}{{\"i\":\"g\",\"T\":\"f\",\"d\":{{\"imagem\":\"imagens/naoexiste.png\"}}}}\n", com_figura(&url));
        let r = tratar(&raiz, &pedido("POST", "/api/projetos?nome=livro", Some("application/x-ndjson"), Some(corpo)));
        assert_eq!(r.status, 201, "{}", r.corpo);
        assert_eq!(json_de(&r)["imagensFaltando"], json!(["naoexiste.png"]));
        assert_eq!(fs::read(raiz.join("livro").join(&url)).unwrap(), PNG);

        // salvar com outra imagem da espera
        let url2 = json_de(&tratar(&raiz, &envio(b"\x89PNG\r\n\x1a\nsegunda", None, true)))["url"].as_str().unwrap().to_string();
        let r = tratar(&raiz, &pedido("PUT", "/api/projetos/livro", Some("application/x-ndjson"), Some(com_figura(&url2))));
        assert_eq!(r.status, 200, "{}", r.corpo);
        assert_eq!(json_de(&r)["imagensFaltando"], json!([]));
        assert!(raiz.join("livro").join(&url2).is_file());
    }

    #[test]
    fn orfas_listar_e_limpar() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path().join("projetos");
        let usada = json_de(&tratar(&raiz, &envio(PNG, None, true)))["url"].as_str().unwrap().to_string();
        let solta = json_de(&tratar(&raiz, &envio(b"\x89PNG\r\n\x1a\nsolta", None, true)))["url"].as_str().unwrap().to_string();
        let corpo = format!("{CAB}\n{{\"i\":\"f\",\"T\":\"f\",\"d\":{{\"imagem\":\"{usada}\"}}}}\n");
        tratar(&raiz, &pedido("POST", "/api/projetos?nome=p", Some("application/x-ndjson"), Some(corpo)));

        let l = json_de(&tratar(&raiz, &pedido("GET", "/api/imagens/orfas", None, None)));
        assert_eq!(l["totalOrfas"], 1);
        assert_eq!(l["orfas"][0]["caminho"], solta);
        assert_eq!(l["orfas"][0]["origem"], "espera");

        assert_eq!(tratar(&raiz, &pedido("POST", "/api/imagens/limpar-orfas", None, None)).status, 403);
        let mut p = pedido("POST", "/api/imagens/limpar-orfas", None, None);
        p.cabecalhos.insert("x-artbook-upload".into(), "1".into());
        let r = json_de(&tratar(&raiz, &p));
        assert_eq!(r["totalRemovidas"], 1);
        assert!(!t.path().join(&solta).exists());
        assert!(t.path().join(&usada).exists()); // a da espera usada pelo projeto fica
        assert!(raiz.join("p").join(&usada).exists());
    }

    #[test]
    fn apagar_com_manter_imagens_devolve_para_a_espera() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path().join("projetos");
        tratar(&raiz, &pedido("POST", "/api/projetos?nome=p", Some("application/x-ndjson"), Some(ndjson(1))));
        let url = json_de(&tratar(&raiz, &envio(PNG, Some("p"), true)))["url"].as_str().unwrap().to_string();
        assert!(!t.path().join(&url).exists());
        tratar(&raiz, &pedido("DELETE", "/api/projetos/p?manter-imagens=1", None, None));
        assert!(!raiz.join("p").exists());
        assert_eq!(fs::read(t.path().join(&url)).unwrap(), PNG);
    }

    #[test]
    fn servir_imagem_acha_na_espera_e_em_qualquer_projeto() {
        let t = tempfile::tempdir().unwrap();
        let raiz = t.path().join("projetos");
        tratar(&raiz, &pedido("POST", "/api/projetos?nome=p", Some("application/x-ndjson"), Some(ndjson(1))));
        let na_espera = json_de(&tratar(&raiz, &envio(PNG, None, true)))["url"].as_str().unwrap().to_string();
        let no_proj = json_de(&tratar(&raiz, &envio(b"\xff\xd8\xffx", Some("p"), true)))["url"].as_str().unwrap().to_string();
        let (bytes, tipo) = servir_imagem(&raiz, &format!("/{na_espera}")).unwrap();
        assert_eq!((bytes.as_slice(), tipo), (PNG, "image/png"));
        assert_eq!(servir_imagem(&raiz, &format!("/{no_proj}")).unwrap().1, "image/jpeg");
        for ruim in ["/imagens/nao.png", "/imagens/../projetos/p/projeto.ndjson", "/imagens/..%2Fprojetos%2Fp%2Fprojeto.ndjson", "/outra/x.png", "/imagens/"] {
            assert!(servir_imagem(&raiz, ruim).is_none(), "{ruim}");
        }
    }

    #[test]
    fn pedido_do_ipc_decodifica_cabecalhos() {
        let c = "%7B%22Content-Type%22%3A%22image%2Fpng%22%2C%22X-Artbook-Upload%22%3A%221%22%7D";
        let p = Pedido::do_ipc("POST", "%2Fapi%2Fimagens", c, vec![1, 2]).unwrap();
        assert_eq!((p.metodo.as_str(), p.caminho.as_str()), ("POST", "/api/imagens"));
        assert_eq!(p.cabecalhos["x-artbook-upload"], "1");
        assert!(Pedido::do_ipc("POST", "/", "nao-json", vec![]).is_err());
    }
}
