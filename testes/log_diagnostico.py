"""Logger append-only para investigações locais; os arquivos de saída são temporários."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ARQUIVO_LOG = Path(__file__).with_name('logs') / 'diagnostico-local.jsonl'


def registrar_log(teste: str, evento: str, **dados: Any) -> None:
    """Acrescenta um evento JSONL sem apagar execuções anteriores."""
    ARQUIVO_LOG.parent.mkdir(parents=True, exist_ok=True)
    linha = {
        'utc': datetime.now(timezone.utc).isoformat(timespec='milliseconds'),
        'teste': teste,
        'evento': evento,
        **dados,
    }
    with ARQUIVO_LOG.open('a', encoding='utf-8') as arquivo:
        arquivo.write(json.dumps(linha, ensure_ascii=False, default=str) + '\n')
