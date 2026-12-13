/* =====================================================
   ROSTO DO ALFRED: esfera de partículas conectadas
   Mexa só na parte CONFIGURAÇÃO para personalizar.
   ===================================================== */

// ====== CONFIGURAÇÃO ======
const CONFIG_ROSTO = {
  quantidadePontos: 260,     // mais pontos = esfera mais densa
  raio: 0.38,                // tamanho da esfera (0.1 a 0.5 do canvas)
  distanciaLinha: 0.28,      // até que distância os pontos se ligam
  tamanhoPonto: 1.4,         // espessura de cada partícula
  cor: '220, 220, 220',      // cor em RGB (sem "rgb()")
  brilho: 0.55,              // 0 = apagado, 1 = brilho total
  velocidadeGiro: 0.0025,    // giro quando está ocioso
  forcaPulso: 0.06,          // quanto a esfera "respira" ao ouvir
  forcaOnda: 0.1,            // tamanho da onda ao falar
  tremulacao: 0.015,         // chance de "falha" na imagem por quadro (0 = nunca)
  nucleoEscuro: true,        // vazio escuro no centro da esfera
};

let falha = 0; // quadros restantes de falha (glitch)
// ==========================

const canvas = document.getElementById('rosto');
const ctx = canvas.getContext('2d');

let estado = 'ocioso';  // 'ocioso' | 'ouvindo' | 'falando'
let pontos = [];
let ligacoes = [];
let anguloX = 0, anguloY = 0, tempo = 0;

// Distribui pontos de forma uniforme numa esfera (espiral de Fibonacci)
function criarPontos() {
  pontos = [];
  const n = CONFIG_ROSTO.quantidadePontos;
  const ouro = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = ouro * i;
    pontos.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
  }
  // Calcula uma vez quais pontos ficam ligados por linhas
  ligacoes = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = pontos[i], b = pontos[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d < CONFIG_ROSTO.distanciaLinha) ligacoes.push([i, j]);
    }
  }
}

function ajustarTamanho() {
  const tam = canvas.clientWidth * devicePixelRatio;
  canvas.width = tam;
  canvas.height = tam;
}

// Gira um ponto em 3D e projeta na tela (2D)
function projetar(p, escala) {
  let { x, y, z } = p;

  // efeito de onda quando está falando
  if (estado === 'falando') {
    const onda = Math.sin(y * 8 + tempo * 0.25) * CONFIG_ROSTO.forcaOnda;
    x *= 1 + onda; z *= 1 + onda;
  }

  // rotação no eixo Y
  const cosY = Math.cos(anguloY), sinY = Math.sin(anguloY);
  [x, z] = [x * cosY - z * sinY, x * sinY + z * cosY];
  // rotação no eixo X
  const cosX = Math.cos(anguloX), sinX = Math.sin(anguloX);
  [y, z] = [y * cosX - z * sinX, y * sinX + z * cosX];

  const perspectiva = 2.5 / (2.5 + z);
  const c = canvas.width / 2;
  return {
    x: c + x * escala * perspectiva,
    y: c + y * escala * perspectiva,
    profundidade: (z + 1) / 2, // 0 = frente, 1 = fundo
  };
}

function desenhar() {
  tempo++;
  const velocidade = estado === 'ocioso' ? 1 : estado === 'ouvindo' ? 3 : 2;
  anguloY += CONFIG_ROSTO.velocidadeGiro * velocidade;
  anguloX = Math.sin(tempo * 0.003) * 0.3;

  // respiração: leve sempre, forte quando está ouvindo
  const forca = estado === 'ouvindo' ? CONFIG_ROSTO.forcaPulso : 0.015;
  const pulso = 1 + Math.sin(tempo * (estado === 'ouvindo' ? 0.15 : 0.03)) * forca;
  const escala = canvas.width * CONFIG_ROSTO.raio * pulso;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const proj = pontos.map(p => projetar(p, escala));

  // falhas aleatórias: a esfera some/desloca por alguns quadros
  if (falha === 0 && Math.random() < CONFIG_ROSTO.tremulacao) falha = 3 + Math.floor(Math.random() * 5);
  let brilho = CONFIG_ROSTO.brilho;
  let desvio = 0;
  if (falha > 0) {
    falha--;
    brilho *= Math.random() * 0.6;
    desvio = (Math.random() - 0.5) * canvas.width * 0.02;
  }
  if (estado !== 'ocioso') brilho = Math.min(1, brilho * 1.5);
  ctx.save();
  ctx.translate(desvio, 0);

  // núcleo: uma sombra escura que "engole" o centro
  if (CONFIG_ROSTO.nucleoEscuro) {
    const c = canvas.width / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, escala * 0.9);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
    g.addColorStop(0.6, 'rgba(0, 0, 0, 0.6)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, escala, 0, Math.PI * 2);
    ctx.fill();
  }

  // linhas
  ctx.lineWidth = devicePixelRatio * 0.6;
  for (const [i, j] of ligacoes) {
    const a = proj[i], b = proj[j];
    const alfa = (1 - (a.profundidade + b.profundidade) / 2) * 0.35 * brilho;
    ctx.strokeStyle = `rgba(${CONFIG_ROSTO.cor}, ${alfa})`;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // pontos
  for (const p of proj) {
    const alfa = (1 - p.profundidade * 0.9) * brilho;
    ctx.fillStyle = `rgba(${CONFIG_ROSTO.cor}, ${alfa})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, CONFIG_ROSTO.tamanhoPonto * devicePixelRatio * (1.2 - p.profundidade * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  requestAnimationFrame(desenhar);
}

// Chamado pelo script.js para trocar o estado do rosto
function mudarEstadoRosto(novo) {
  estado = novo;
}

window.addEventListener('resize', ajustarTamanho);
ajustarTamanho();
criarPontos();
desenhar();
