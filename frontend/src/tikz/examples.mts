// Exemplos de código TikZ pré-configurados.
export const EXAMPLES: Record<string, string> = {
  circle: `\\begin{tikzpicture}
  \\draw[thick, fill=blue!15] (0,0) circle (1.5cm);
  \\draw[->, thick, red] (0,0) -- (1.5,0) node[midway, above] {$r$};
  \\node[below] at (0,-1.6) {Círculo de raio $r$};
\\end{tikzpicture}`,

  graph: `\\begin{tikzpicture}[node distance=2cm, every node/.style={circle, draw=blue!60, fill=blue!5, thick}]
  \\node (A) {$q_0$};
  \\node (B) [right of=A] {$q_1$};
  \\node (C) [below of=A] {$q_2$};

  \\draw[->, thick] (A) edge node[above, draw=none, fill=none] {$a$} (B);
  \\draw[->, thick] (A) edge node[left, draw=none, fill=none] {$b$} (C);
  \\draw[->, thick] (B) edge[bend left] node[right, draw=none, fill=none] {$c$} (C);
\\end{tikzpicture}`,

  axes: `\\begin{tikzpicture}[scale=0.8]
  \\draw[->] (-0.5,0) -- (4.5,0) node[right] {$x$};
  \\draw[->] (0,-1.5) -- (0,3.5) node[above] {$y$};
  \\draw[domain=0:4, smooth, variable=\\x, blue, thick] plot ({\\x}, {sin(\\x r) + 1.2});
  \\node[blue, right] at (4, 1.2) {$f(x) = \\sin(x) + 1.2$};
\\end{tikzpicture}`,

  neural: `\\begin{tikzpicture}[x=2.4cm, y=1cm, neuron/.style={circle, draw, thick, minimum size=0.75cm, inner sep=0}]
  \\foreach \\i in {1,2,3} {
\\node[neuron, fill=green!20] (I\\i) at (0,-\\i) {};
  }
  \\foreach \\j in {1,2,3,4} {
\\node[neuron, fill=blue!20] (H\\j) at (1,-\\j+0.5) {};
  }
  \\foreach \\k in {1,2} {
\\node[neuron, fill=orange!30] (O\\k) at (2,-\\k-0.5) {};
  }
  \\foreach \\i in {1,2,3} {
\\foreach \\j in {1,2,3,4} {
  \\draw[->, gray!70] (I\\i) -- (H\\j);
}
  }
  \\foreach \\j in {1,2,3,4} {
\\foreach \\k in {1,2} {
  \\draw[->, gray!70] (H\\j) -- (O\\k);
}
  }
  \\node[above=4pt] at (0,-0.6) {Entrada};
  \\node[above=4pt] at (1,0.1) {Oculta};
  \\node[above=4pt] at (2,-0.6) {Saída};
  \\node[right] at (O1.east) {$\\hat{y}_1$};
  \\node[right] at (O2.east) {$\\hat{y}_2$};
\\end{tikzpicture}`,

  fluxo: `\\usetikzlibrary{shapes.geometric, arrows.meta, positioning}
\\begin{tikzpicture}[node distance=0.9cm and 1.8cm, >={Stealth[length=2.5mm]},
  box/.style={rectangle, rounded corners, draw, thick, fill=blue!10, minimum width=2.6cm, minimum height=0.8cm, align=center},
  dec/.style={diamond, draw, thick, fill=yellow!25, aspect=2.2, align=center, inner sep=1pt}]
  \\node[box, fill=green!20] (ini) {Início};
  \\node[box, below=of ini] (ler) {Ler $n$, $f \\leftarrow 1$};
  \\node[dec, below=of ler] (d) {$n > 1$?};
  \\node[box, below=of d] (fat) {$f \\leftarrow f \\cdot n$ \\\\ $n \\leftarrow n - 1$};
  \\node[box, right=of d, fill=orange!25] (fim) {Imprimir $f$};
  \\draw[->] (ini) -- (ler);
  \\draw[->] (ler) -- (d);
  \\draw[->] (d) -- node[right] {sim} (fat);
  \\draw[->] (d) -- node[above] {não} (fim);
  \\draw[->] (fat.west) -- ++(-1.4,0) |- (d.west);
\\end{tikzpicture}`,

  seno: `\\begin{tikzpicture}[scale=1.2]
  \\draw[very thin, gray!40] (0,-1.5) grid[xstep=0.7854, ystep=0.5] (6.4,1.5);
  \\fill[blue!20] (0,0) -- plot[domain=0:3.14159, samples=40, variable=\\x] ({\\x},{1.2*sin(\\x r)}) -- (3.14159,0) -- cycle;
  \\fill[red!20] (3.14159,0) -- plot[domain=3.14159:6.28318, samples=40, variable=\\x] ({\\x},{1.2*sin(\\x r)}) -- (6.28318,0) -- cycle;
  \\draw[->, thick] (-0.3,0) -- (6.8,0) node[right] {$x$};
  \\draw[->, thick] (0,-1.7) -- (0,1.7) node[above] {$y$};
  \\draw[domain=0:6.28318, samples=80, smooth, variable=\\x, blue!70!black, very thick] plot ({\\x},{1.2*sin(\\x r)});
  \\draw[domain=0:6.28318, samples=80, smooth, variable=\\x, red!70!black, thick, dashed] plot ({\\x},{0.6*cos(2*\\x r)});
  \\foreach \\x/\\l in {1.5708/{\\pi/2}, 3.14159/{\\pi}, 4.71239/{3\\pi/2}, 6.28318/{2\\pi}} {
\\draw (\\x,0.07) -- (\\x,-0.07) node[below=2pt] {$\\l$};
  }
  \\node[blue!70!black, anchor=west] at (0.9,1.45) {$1{,}2\\sin x$};
  \\node[red!70!black, anchor=west] at (3.7,1.45) {$0{,}6\\cos 2x$};
\\end{tikzpicture}`
};
