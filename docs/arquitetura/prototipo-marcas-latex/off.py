# linhas injetadas = do hook com marcas + sonda
import pathlib
P=pathlib.Path(__file__).resolve().parents[3]/'frontend/public/busytex'
h=open('hookm.tex').read()+(P/'captura.tex').read_text().replace('\\input{medidas.tex}',(P/'medidas.tex').read_text()+'\n')
print(h.count('\n'))
