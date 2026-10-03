"""Logger JSONL persistente do teste de estrutura local."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG = ROOT / 'testes' / 'logs' / 'estrutura-browser.jsonl'


def registrar_log(origem: str, evento: str, **campos) -> None:
    LOG.parent.mkdir(parents=True, exist_ok=True)
    registro = {
        'utc': datetime.now(timezone.utc).isoformat(),
        'origem': origem,
        'evento': evento,
        **campos,
    }
    with LOG.open('a', encoding='utf-8') as arquivo:
        arquivo.write(json.dumps(registro, ensure_ascii=False, default=str) + '\n')
