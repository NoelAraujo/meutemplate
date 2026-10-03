# Avaliação visual WebP

Abra `index.html` no navegador. Para reproduzir as imagens e o relatório, rode da raiz do workspace:

```sh
python3 testes/compactacao-figuras/gerar-avaliacao-visual.py
```

A página compara cada PNG original com WebP q0, q10, q20, q30, q40, q50, q60, q70, q80, q90 e q100. Q40 abre selecionado como preferência visual inicial para estas amostras. As variantes mantêm as dimensões. O tamanho e a redução são informados; a qualidade precisa ser avaliada visualmente. Q100 ainda é compressão com perda.
