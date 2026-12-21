pub mod api;

use std::path::PathBuf;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

/// A pasta onde ficam os projetos: `MEUTEMPLATE_PROJETOS`, ou `Documentos/MeuTemplate/projetos`.
fn pasta_de_projetos(app: &tauri::AppHandle) -> PathBuf {
    if let Some(p) = std::env::var_os("MEUTEMPLATE_PROJETOS") {
        return PathBuf::from(p);
    }
    let base = app.path().document_dir()
        .or_else(|_| app.path().home_dir())
        .unwrap_or_else(|_| PathBuf::from("."));
    base.join("MeuTemplate").join("projetos")
}

struct Raiz(PathBuf);

/// Pedidos com corpo de texto (JSON, NDJSON).
#[tauri::command]
fn api(raiz: tauri::State<Raiz>, pedido: api::PedidoTexto) -> api::Resposta {
    api::tratar(&raiz.0, &pedido.into())
}

/// Pedidos com corpo binário (imagens): os bytes vão crus; o resto, em cabeçalhos do IPC.
#[tauri::command]
fn api_bruto(raiz: tauri::State<Raiz>, request: tauri::ipc::Request<'_>) -> Result<api::Resposta, String> {
    let tauri::ipc::InvokeBody::Raw(corpo) = request.body() else {
        return Err("corpo binário esperado".into());
    };
    let h = |nome: &str| request.headers().get(nome).and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
    let pedido = api::Pedido::do_ipc(&h("x-mt-metodo"), &h("x-mt-caminho"), &h("x-mt-cabecalhos"), corpo.clone())?;
    Ok(api::tratar(&raiz.0, &pedido))
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![api, api_bruto])
        .setup(|app| {
            let raiz = pasta_de_projetos(app.handle());
            std::fs::create_dir_all(&raiz)?;
            app.manage(Raiz(raiz.clone()));
            let janela = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("MeuTemplate")
                .inner_size(1280.0, 800.0)
                .initialization_script(include_str!("shim.js"))
                // `<img src="imagens/x.png">` vira `tauri://localhost/imagens/x.png`: responde do disco.
                .on_web_resource_request(move |req, resp| {
                    if let Some((bytes, tipo)) = api::servir_imagem(&raiz, req.uri().path()) {
                        *resp.status_mut() = tauri::http::StatusCode::OK;
                        resp.headers_mut().insert("Content-Type", tipo.parse().unwrap());
                        resp.headers_mut().insert("Cache-Control", "no-cache".parse().unwrap());
                        *resp.body_mut() = std::borrow::Cow::Owned(bytes);
                    }
                });
            #[cfg(feature = "e2e")]
            let janela = match std::env::var("MEUTEMPLATE_E2E_JS").ok().and_then(|p| std::fs::read_to_string(p).ok()) {
                Some(js) => janela.initialization_script(js),
                None => janela,
            };
            janela.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o MeuTemplate");
}
