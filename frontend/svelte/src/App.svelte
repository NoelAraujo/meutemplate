<script>
  import EditorCompleto from './componentes/EditorCompleto.svelte';
  import ModalProjetos from './componentes/ModalProjetos.svelte';
  // Ponto de extensão da nuvem: entrar, conta e contratação. Em self-host é o
  // stub vazio — nenhuma tela de cadastro, nenhuma exigência de conta.
  // Ver docs/arquitetura/PLANO-OPEN-CORE.md §5.4.
  import { ContaModais } from '@app/enterprise';
  import { docStore } from './stores/documentoStore.svelte.ts';
  import { projetoService } from './services/projetoService.ts';
  import { exportService } from './services/exportService.ts';
  import { obterMotor } from './motor/motorReal.ts';

  let modalProjetosAberto = $state(false);

  function abrirProjetos() {
    modalProjetosAberto = true;
  }

  // Superfície de testes do protótipo (ver testes/reconstrucao-svelte).
  if (typeof window !== 'undefined') {
    window.__testeSvelte = {
      docStore,
      projetoService,
      exportService,
      obterMotor,
      abrirProjetos,
      runtimeEditor: 'original-hibrido',
      storeDoPrototipo: true,
      editorCompleto: true
    };
  }
</script>

<EditorCompleto onAbrirProjetos={abrirProjetos} />

<ModalProjetos
  aberto={modalProjetosAberto}
  onFechar={() => modalProjetosAberto = false}
/>

<ContaModais />
