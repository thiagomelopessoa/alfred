/* =====================================================
   ROSTO DO MISTER CROW: imagem desenhada com partículas
   Mexa só na parte CONFIGURAÇÃO para personalizar.
   Se a imagem não carregar, aparece a esfera antiga.
   ===================================================== */

// ====== CONFIGURAÇÃO ======
const CONFIG_ROSTO = {
  imagem: 'alfred.jpg',      // arquivo do rosto (desenho claro sobre fundo escuro)
  inverter: false,           // true se o desenho for escuro sobre fundo claro
  resolucao: 110,            // densidade de partículas (mais = mais detalhe, mais pesado)
  limiar: 0.35,              // só vira partícula o que for mais claro que isso (0 a 1)
  espalhamento: 0.6,         // quanto cada partícula sai do lugar exato (0 = grade certinha)
  relevo: 0.12,              // profundidade 3D das partículas (dá o efeito ao balançar)
  balanco: 0.35,             // quanto o rosto vira para os lados (em radianos)
  raio: 0.42,                // tamanho do rosto (0.1 a 0.5 do canvas)
  distanciaLinha: 1.7,       // liga partículas até essa distância (em "casas" da grade)
  tamanhoPonto: 1.1,         // espessura de cada partícula
  cor: '220, 220, 220',      // cor em RGB (sem "rgb()")
  brilho: 0.75,              // 0 = apagado, 1 = brilho total
  forcaPulso: 0.05,          // quanto o rosto "respira" ao ouvir
  forcaFala: 0.06,           // quanto a boca mexe ao falar
  tremulacao: 0.015,         // chance de "falha" na imagem por quadro (0 = nunca)
  poeira: 70,                // partículas soltas flutuando em volta

  // usados só pela esfera reserva (quando a imagem não carrega)
  esferaPontos: 260,
  esferaDistancia: 0.28,
};
// ==========================

const canvas = document.getElementById('rosto');
const ctx = canvas.getContext('2d');

let estado = 'ocioso';  // 'ocioso' | 'ouvindo' | 'falando'
let modo = 'esfera';    // 'imagem' | 'esfera'
let pontos = [];        // { x, y, z, luz, fase }
let ligacoes = [];
let poeira = [];
let anguloX = 0, anguloY = 0, tempo = 0;
let falha = 0, faixaFalha = null; // quadros restantes de falha (glitch)

// ---------- Partículas a partir da imagem ----------
function pontosDaImagem(img) {
  const n = CONFIG_ROSTO.resolucao;
  const alt = Math.round(n * img.height / img.width);
  const tela = document.createElement('canvas');
  tela.width = n; tela.height = alt;
  const c = tela.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0, n, alt);
  const dados = c.getImageData(0, 0, n, alt).data; // falha se a página foi aberta por file://

  // lê o brilho de cada pixel e guarda os que passam do limiar
  const achados = [];
  let minX = n, maxX = 0, minY = alt, maxY = 0;
  for (let y = 0; y < alt; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      let luz = (dados[i] * 0.299 + dados[i + 1] * 0.587 + dados[i + 2] * 0.114) / 255;
      if (CONFIG_ROSTO.inverter) luz = 1 - luz;
      luz *= dados[i + 3] / 255; // fundo transparente conta como escuro
      if (luz < CONFIG_ROSTO.limiar) continue;
      achados.push({ x, y, luz });
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  if (!achados.length) throw new Error('nenhuma parte clara na imagem');

  // centraliza o desenho e encaixa no espaço de -1 a 1
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const meio = Math.max(maxX - minX, maxY - minY) / 2 || 1;
  const casa = 1 / meio; // tamanho de uma "casa" da grade nesse espaço
  pontos = achados.map(p => ({
    x: (p.x - cx + (Math.random() - 0.5) * CONFIG_ROSTO.espalhamento) * casa,
    y: (p.y - cy + (Math.random() - 0.5) * CONFIG_ROSTO.espalhamento) * casa,
    z: (Math.random() - 0.5) * CONFIG_ROSTO.relevo,
    luz: p.luz,
    fase: Math.random() * Math.PI * 2,
  }));
  ligacoes = ligarVizinhos(CONFIG_ROSTO.distanciaLinha * casa);
}

// Liga pontos próximos usando uma grade, para não comparar todos com todos
function ligarVizinhos(dist) {
  const balde = new Map();
  const chave = (gx, gy) => gx + ',' + gy;
  pontos.forEach((p, i) => {
    const k = chave(Math.floor(p.x / dist), Math.floor(p.y / dist));
    if (!balde.has(k)) balde.set(k, []);
    balde.get(k).push(i);
  });
  const lista = [];
  pontos.forEach((a, i) => {
    const gx = Math.floor(a.x / dist), gy = Math.floor(a.y / dist);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of balde.get(chave(gx + dx, gy + dy)) || []) {
        if (j <= i) continue;
        const b = pontos[j];
        if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < dist) lista.push([i, j]);
      }
    }
  });
  return lista;
}

// ---------- Esfera reserva ----------
function pontosDaEsfera() {
  const n = CONFIG_ROSTO.esferaPontos;
  const ouro = Math.PI * (3 - Math.sqrt(5));
  pontos = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    pontos.push({ x: Math.cos(ouro * i) * r, y, z: Math.sin(ouro * i) * r, luz: 0.75, fase: Math.random() * 6 });
  }
  ligacoes = ligarVizinhos(CONFIG_ROSTO.esferaDistancia);
}

function criarPoeira() {
  poeira = Array.from({ length: CONFIG_ROSTO.poeira }, () => ({
    x: (Math.random() - 0.5) * 2.6,
    y: (Math.random() - 0.5) * 2.6,
    v: 0.001 + Math.random() * 0.003,
    fase: Math.random() * Math.PI * 2,
  }));
}

function ajustarTamanho() {
  const tam = canvas.clientWidth * devicePixelRatio;
  canvas.width = tam;
  canvas.height = tam;
}

// Gira um ponto em 3D e projeta na tela (2D)
function projetar(p, escala) {
  let { x, y, z } = p;

  // leve tremor de cada partícula, como se estivesse viva
  x += Math.sin(tempo * 0.02 + p.fase) * 0.004;
  y += Math.cos(tempo * 0.017 + p.fase) * 0.004;

  if (estado === 'falando') {
    if (modo === 'imagem') {
      // a parte de baixo (boca) abre e fecha, com uma onda passando
      const boca = Math.max(0, y - 0.2) * (0.5 + 0.5 * Math.sin(tempo * 0.35));
      y += boca * CONFIG_ROSTO.forcaFala * 6;
      x *= 1 + Math.sin(y * 10 - tempo * 0.2) * CONFIG_ROSTO.forcaFala * 0.3;
    } else {
      const onda = Math.sin(y * 8 + tempo * 0.25) * 0.1;
      x *= 1 + onda; z *= 1 + onda;
    }
  }

  // ao ouvir, as partículas se afastam um pouco do centro
  if (estado === 'ouvindo') {
    const s = 1 + Math.sin(tempo * 0.15 + p.fase) * 0.015;
    x *= s; y *= s;
  }

  // falha: uma faixa horizontal do rosto escorrega para o lado
  if (faixaFalha && y > faixaFalha.de && y < faixaFalha.ate) x += faixaFalha.desvio;

  const cosY = Math.cos(anguloY), sinY = Math.sin(anguloY);
  [x, z] = [x * cosY - z * sinY, x * sinY + z * cosY];
  const cosX = Math.cos(anguloX), sinX = Math.sin(anguloX);
  [y, z] = [y * cosX - z * sinX, y * sinX + z * cosX];

  const perspectiva = 2.5 / (2.5 + z);
  const c = canvas.width / 2;
  return {
    x: c + x * escala * perspectiva,
    y: c + y * escala * perspectiva,
    profundidade: modo === 'imagem' ? 0.5 + z : (z + 1) / 2, // 0 = frente, 1 = fundo
  };
}

function desenhar() {
  tempo++;
  const velocidade = estado === 'ocioso' ? 1 : estado === 'ouvindo' ? 3 : 2;
  if (modo === 'imagem') {
    // balança de um lado para o outro, sem virar de costas
    anguloY = Math.sin(tempo * 0.004 * velocidade) * CONFIG_ROSTO.balanco;
    anguloX = Math.sin(tempo * 0.003) * CONFIG_ROSTO.balanco * 0.3;
  } else {
    anguloY += 0.0025 * velocidade;
    anguloX = Math.sin(tempo * 0.003) * 0.3;
  }

  // respiração: leve sempre, forte quando está ouvindo
  const forca = estado === 'ouvindo' ? CONFIG_ROSTO.forcaPulso : 0.012;
  const pulso = 1 + Math.sin(tempo * (estado === 'ouvindo' ? 0.15 : 0.03)) * forca;
  const raio = modo === 'imagem' ? CONFIG_ROSTO.raio : 0.38;
  const escala = canvas.width * raio * pulso;

  // falhas aleatórias: o rosto pisca, treme e uma faixa escorrega
  if (falha === 0 && Math.random() < CONFIG_ROSTO.tremulacao) falha = 3 + Math.floor(Math.random() * 6);
  let brilho = CONFIG_ROSTO.brilho;
  let desvio = 0;
  faixaFalha = null;
  if (falha > 0) {
    falha--;
    brilho *= 0.3 + Math.random() * 0.5;
    desvio = (Math.random() - 0.5) * canvas.width * 0.02;
    const de = Math.random() * 2 - 1;
    faixaFalha = { de, ate: de + 0.1 + Math.random() * 0.25, desvio: (Math.random() - 0.5) * 0.25 };
  }
  if (estado !== 'ocioso') brilho = Math.min(1, brilho * 1.3);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const proj = pontos.map(p => projetar(p, escala));
  const c = canvas.width / 2;

  ctx.save();
  ctx.translate(desvio, 0);

  // núcleo escuro: uma sombra que "engole" o centro (só na esfera)
  if (modo === 'esfera') {
    const g = ctx.createRadialGradient(c, c, 0, c, c, escala * 0.9);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
    g.addColorStop(0.6, 'rgba(0, 0, 0, 0.6)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, escala, 0, Math.PI * 2);
    ctx.fill();
  }

  // poeira: partículas soltas subindo devagar em volta do rosto
  for (const d of poeira) {
    d.y -= d.v;
    if (d.y < -1.3) { d.y = 1.3; d.x = (Math.random() - 0.5) * 2.6; }
    const alfa = (0.15 + 0.15 * Math.sin(tempo * 0.03 + d.fase)) * brilho;
    ctx.fillStyle = `rgba(${CONFIG_ROSTO.cor}, ${alfa})`;
    ctx.fillRect(c + d.x * escala, c + d.y * escala, devicePixelRatio, devicePixelRatio);
  }

  // linhas: desenhadas em poucos grupos de transparência, para ficar leve
  const grupos = 6;
  const caminhos = Array.from({ length: grupos }, () => new Path2D());
  for (const [i, j] of ligacoes) {
    const a = proj[i], b = proj[j];
    const nivel = (1 - (a.profundidade + b.profundidade) / 2) * Math.min(pontos[i].luz, pontos[j].luz);
    const g = Math.max(0, Math.min(grupos - 1, Math.floor(nivel * grupos)));
    caminhos[g].moveTo(a.x, a.y);
    caminhos[g].lineTo(b.x, b.y);
  }
  ctx.lineWidth = devicePixelRatio * 0.5;
  caminhos.forEach((caminho, g) => {
    ctx.strokeStyle = `rgba(${CONFIG_ROSTO.cor}, ${((g + 1) / grupos) * 0.3 * brilho})`;
    ctx.stroke(caminho);
  });

  // partículas: piscam de leve, cada uma no seu ritmo
  for (let k = 0; k < proj.length; k++) {
    const p = proj[k], base = pontos[k];
    const cintila = 0.7 + 0.3 * Math.sin(tempo * 0.05 + base.fase);
    const alfa = Math.max(0, (1 - p.profundidade * 0.9) * base.luz * cintila * brilho);
    const tam = CONFIG_ROSTO.tamanhoPonto * devicePixelRatio * (1.2 - p.profundidade * 0.6);
    ctx.fillStyle = `rgba(${CONFIG_ROSTO.cor}, ${alfa})`;
    ctx.fillRect(p.x - tam / 2, p.y - tam / 2, tam, tam);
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
criarPoeira();
pontosDaEsfera(); // começa com a esfera enquanto a imagem carrega

const imagem = new Image();
imagem.onload = () => {
  try {
    pontosDaImagem(imagem);
    modo = 'imagem';
  } catch (erro) {
    console.warn('Rosto: não deu para usar a imagem, ficando com a esfera.', erro);
  }
};
imagem.onerror = () => console.warn('Rosto: imagem não encontrada:', CONFIG_ROSTO.imagem);
imagem.src = CONFIG_ROSTO.imagem;

desenhar();
