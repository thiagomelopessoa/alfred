/* =====================================================
   PAINEL MISTER CROW: relógio, clima, voz e comandos
   ===================================================== */

// Cidade padrão caso o navegador não libere a localização
const LOCAL_PADRAO = { lat: -23.55, lon: -46.63, nome: 'São Paulo' };

// ---------- RELÓGIO ----------
function atualizarRelogio() {
  const agora = new Date();
  document.getElementById('hora').textContent =
    agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('data').textContent =
    agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}
setInterval(atualizarRelogio, 1000);
atualizarRelogio();

// ---------- CLIMA (Open-Meteo, grátis e sem chave) ----------
const CODIGOS_CLIMA = {
  0: 'céu limpo', 1: 'poucas nuvens', 2: 'parcialmente nublado', 3: 'nublado',
  45: 'neblina', 48: 'neblina', 51: 'garoa', 53: 'garoa', 55: 'garoa forte',
  61: 'chuva fraca', 63: 'chuva', 65: 'chuva forte', 80: 'pancadas de chuva',
  81: 'pancadas de chuva', 82: 'temporal', 95: 'trovoadas',
};
let climaAtual = null;

async function buscarClima(lat, lon) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`;
    const dados = await (await fetch(url)).json();
    const temp = Math.round(dados.current.temperature_2m);
    const cond = CODIGOS_CLIMA[dados.current.weather_code] || 'condição desconhecida';
    climaAtual = { temp, cond };
    document.getElementById('temp').textContent = `${temp}°C`;
    document.getElementById('cond').textContent = cond;
  } catch {
    document.getElementById('cond').textContent = 'clima indisponível';
  }
}

navigator.geolocation?.getCurrentPosition(
  pos => buscarClima(pos.coords.latitude, pos.coords.longitude),
  () => buscarClima(LOCAL_PADRAO.lat, LOCAL_PADRAO.lon)
);

// ---------- TERMINAL DE LOG ----------
function log(texto, tipo = 'alfred') {
  const linha = document.createElement('div');
  linha.className = tipo;
  const prefixo = tipo === 'user' ? '> você:' : tipo === 'erro' ? '! erro:' : '> mister crow:';
  linha.textContent = `${prefixo} ${texto}`;
  const caixa = document.getElementById('log');
  caixa.appendChild(linha);
  caixa.scrollTop = caixa.scrollHeight;
}

// ---------- FALA (Edge TTS via servidor local) ----------
const SERVIDOR_VOZ = 'http://127.0.0.1:5000/falar';
let audioAtual = null;

// ====== EFEITOS MACABROS NA VOZ ======
const CONFIG_VOZ = {
  efeitos: true,       // false = voz limpa, sem efeitos
  eco: 0.35,           // reverberação de "caverna" (0 a 1)
  duracaoEco: 2.5,     // quanto tempo o eco demora para sumir (segundos)
  distorcao: 12,       // aspereza da voz (0 = nenhuma, 50 = muito rouca)
  tremor: 0.25,        // tremor metálico na voz (0 a 1)
  velocidadeTremor: 30, // velocidade do tremor (Hz)
  graves: 4,           // reforço nos graves (em dB)
};
// =====================================

let audioCtx = null;
let entradaEfeitos = null;

// Monta uma vez a cadeia de efeitos: distorção → graves → tremor → (voz + eco)
function criarEfeitos() {
  audioCtx = new AudioContext();
  const ctxA = audioCtx;

  const distorcao = ctxA.createWaveShaper();
  const k = CONFIG_VOZ.distorcao;
  const curva = new Float32Array(1024);
  for (let i = 0; i < curva.length; i++) {
    const x = (i / (curva.length - 1)) * 2 - 1;
    curva[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  distorcao.curve = curva;
  distorcao.oversample = '4x';

  const graves = ctxA.createBiquadFilter();
  graves.type = 'lowshelf';
  graves.frequency.value = 200;
  graves.gain.value = CONFIG_VOZ.graves;

  // tremor: o volume oscila rápido, dando um tom metálico de "possuído"
  const tremor = ctxA.createGain();
  tremor.gain.value = 1 - CONFIG_VOZ.tremor / 2;
  const oscilador = ctxA.createOscillator();
  oscilador.frequency.value = CONFIG_VOZ.velocidadeTremor;
  const profundidade = ctxA.createGain();
  profundidade.gain.value = CONFIG_VOZ.tremor / 2;
  oscilador.connect(profundidade).connect(tremor.gain);
  oscilador.start();

  // eco: resposta de sala feita com ruído que vai sumindo
  const eco = ctxA.createConvolver();
  const tam = Math.floor(ctxA.sampleRate * CONFIG_VOZ.duracaoEco);
  const impulso = ctxA.createBuffer(2, tam, ctxA.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const d = impulso.getChannelData(canal);
    for (let i = 0; i < tam; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / tam, 3);
  }
  eco.buffer = impulso;
  const volumeEco = ctxA.createGain();
  volumeEco.gain.value = CONFIG_VOZ.eco;

  // a distorção aumenta o volume; compensa um pouco
  const saida = ctxA.createGain();
  saida.gain.value = 0.8;

  distorcao.connect(graves).connect(tremor);
  tremor.connect(saida);
  tremor.connect(eco).connect(volumeEco).connect(saida);
  saida.connect(ctxA.destination);
  entradaEfeitos = distorcao;
}

// Passa o áudio pelos efeitos (se der errado, toca a voz limpa)
function aplicarEfeitos(audio) {
  if (!CONFIG_VOZ.efeitos) return;
  try {
    if (!audioCtx) criarEfeitos();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    audioCtx.createMediaElementSource(audio).connect(entradaEfeitos);
  } catch (erro) {
    log('efeitos de voz desligados: ' + erro.message, 'erro');
  }
}

async function falar(texto) {
  log(texto);
  if (audioAtual) audioAtual.pause();
  try {
    const resposta = await fetch(`${SERVIDOR_VOZ}?texto=${encodeURIComponent(texto)}`);
    if (!resposta.ok) throw new Error();
    const url = URL.createObjectURL(await resposta.blob());
    audioAtual = new Audio(url);
    aplicarEfeitos(audioAtual);
    audioAtual.onplay = () => definirEstado('falando');
    audioAtual.onended = () => {
      definirEstado('ocioso');
      URL.revokeObjectURL(url); // libera a memória do áudio
    };
    audioAtual.play();
  } catch (erro) {
    log('servidor de voz falhou: ' + erro.message, 'erro');
    falarNavegador(texto); // servidor desligado? usa a voz do navegador
  }
}

// Plano B: voz do navegador
function falarNavegador(texto) {
  const fala = new SpeechSynthesisUtterance(texto);
  fala.lang = 'pt-BR';
  fala.pitch = 0.3; // bem grave
  fala.rate = 0.85; // mais lento
  fala.onstart = () => definirEstado('falando');
  fala.onend = () => definirEstado('ocioso');
  speechSynthesis.speak(fala);
}

// Troca o estado do rosto, o texto de status e o botão
function definirEstado(estado) {
  mudarEstadoRosto(estado);
  document.getElementById('status').textContent = estado.toUpperCase();
  document.getElementById('mic').classList.toggle('ativo', estado === 'ouvindo');
}

// ---------- LEMBRETES (salvos no navegador) ----------
let notas = JSON.parse(localStorage.getItem('alfred-notas') || '[]');
function mostrarNotas() {
  const lista = document.getElementById('notas');
  lista.innerHTML = '';
  notas.forEach(n => {
    const li = document.createElement('li');
    li.textContent = n;
    lista.appendChild(li);
  });
  localStorage.setItem('alfred-notas', JSON.stringify(notas));
}
mostrarNotas();

// ---------- CÉREBRO: IA local (Ollama) ----------
const OLLAMA_URL = 'http://localhost:11434/api/chat';
const MODELO_IA = 'qwen3.5:4b';
const MAX_FRASES = 3;          // corta a resposta depois de 3 frases
const PERSONALIDADE =
  'Você é o Mister Crow, assistente pessoal de voz do Thiago Melo. ' +
  'Responda SEMPRE em português do Brasil, em 1 ou 2 frases curtas e diretas. ' +
  'Responda só o que foi perguntado, sem divagar. ' +
  'Sem listas, sem emojis e sem markdown: sua resposta será falada em voz alta. ' +
  'Você só sabe de notícias e fatos recentes quando receber resultados de busca abaixo. ' +
  'Sem resultados de busca, diga que não encontrou essa informação. ' +
  'Se não souber algo, diga que não sabe. Nunca invente.';

const SERVIDOR_BUSCA = 'http://127.0.0.1:5000/buscar';

// Palavras que indicam que a pergunta precisa de informação atual
const PRECISA_INTERNET = [
  'hoje', 'ontem', 'agora', 'atual', 'último', 'ultimo', 'última', 'ultima',
  'notícia', 'noticia', 'quem ganhou', 'resultado', 'placar', 'jogo', 'luta',
  'preço', 'preco', 'cotação', 'cotacao', 'lançamento', 'lancamento', 'quando vai',
  'na internet', 'pesquisa pra mim', 'procura pra mim',
];
const PALAVRAS_NOTICIA = ['notícia', 'noticia', 'ontem', 'quem ganhou', 'resultado', 'placar', 'luta', 'jogo'];

async function buscarNaInternet(pergunta) {
  const t = pergunta.toLowerCase();
  if (!PRECISA_INTERNET.some(p => t.includes(p))) return null;
  const tipo = PALAVRAS_NOTICIA.some(p => t.includes(p)) ? 'noticias' : 'geral';
  log(`buscando na internet (${tipo})...`);
  try {
    const resp = await fetch(`${SERVIDOR_BUSCA}?tipo=${tipo}&q=${encodeURIComponent(pergunta)}`);
    const dados = await resp.json();
    if (!dados.resultados?.length) return null;
    return dados.resultados
      .map((r, i) => `[${i + 1}] ${r.titulo} (${r.data || 'sem data'}): ${r.resumo}`)
      .join('\n');
  } catch {
    log('busca na internet falhou (servidor desligado?)', 'erro');
    return null;
  }
}

let historico = [];   // lembra as últimas mensagens da conversa
let pensando = false; // evita mandar uma pergunta nova antes da anterior terminar

// Informações do momento, enviadas junto com cada pergunta
function contextoAtual() {
  const agora = new Date();
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const clima = climaAtual ? `${climaAtual.temp} graus, ${climaAtual.cond}` : 'desconhecido';
  return `Agora: ${data}, ${hora} (horário de Brasília). Clima local: ${clima}.`;
}

function limitarFrases(texto) {
  const frases = texto.match(/[^.!?]+[.!?]+/g) || [texto];
  return frases.slice(0, MAX_FRASES).map(f => f.trim()).join(' ');
}

async function perguntarIA(pergunta) {
  if (pensando) return log('ainda estou pensando na pergunta anterior...', 'erro');
  pensando = true;
  definirEstado('pensando');
  log('pensando...');
  historico.push({ role: 'user', content: pergunta });
  historico = historico.slice(-6); // guarda só as 6 últimas

  try {
    // se a pergunta for sobre algo atual, pesquisa antes
    const resultadosWeb = await buscarNaInternet(pergunta);
    let sistema = PERSONALIDADE + ' ' + contextoAtual();
    if (resultadosWeb) {
      sistema += '\n\nResultados de uma busca na internet feita agora ' +
        '(use-os para responder, sem citar números de fonte; se não responderem, diga que não encontrou):\n' +
        resultadosWeb;
    }

    const resposta = await fetch(OLLAMA_URL, {
      method: 'POST',
      body: JSON.stringify({
        model: MODELO_IA,
        messages: [
          { role: 'system', content: sistema },
          ...historico,
        ],
        stream: false,
        think: false,           // sem raciocínio longo: responde mais rápido
        keep_alive: '30m',      // mantém o modelo carregado na placa de vídeo
        options: {
          num_predict: 120,     // limite de tamanho da resposta
          temperature: 0.5,     // menos "criativo" = menos confuso
        },
      }),
    });
    if (!resposta.ok) throw new Error(`Ollama respondeu ${resposta.status}`);
    const dados = await resposta.json();

    // limpa restos de raciocínio e símbolos que soariam estranhos falados
    let texto = dados.message.content
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      .replace(/[*#_`]/g, '')
      .trim();
    texto = limitarFrases(texto);

    historico.push({ role: 'assistant', content: texto });
    falar(texto || 'Fiquei sem palavras dessa vez.');
  } catch (erro) {
    log('cérebro (Ollama) falhou: ' + erro.message, 'erro');
    falar('Meu cérebro está desligado. Verifique se o Ollama está aberto.');
  } finally {
    pensando = false;
  }
}

// "Aquece" o modelo assim que o painel abre, para a 1ª pergunta não demorar
fetch(OLLAMA_URL, {
  method: 'POST',
  body: JSON.stringify({ model: MODELO_IA, messages: [], keep_alive: '30m' }),
}).catch(() => log('Ollama não encontrado. O cérebro está desligado.', 'erro'));

// ---------- MODO FOCO (Pomodoro) ----------
let intervaloFoco = null;
function iniciarFoco(minutos = 25) {
  clearInterval(intervaloFoco);
  let restante = minutos * 60;
  const el = document.getElementById('timer');
  intervaloFoco = setInterval(() => {
    restante--;
    const m = String(Math.floor(restante / 60)).padStart(2, '0');
    const s = String(restante % 60).padStart(2, '0');
    el.textContent = `${m}:${s}`;
    if (restante <= 0) {
      clearInterval(intervaloFoco);
      falar('Tempo de foco encerrado. Hora de uma pausa.');
    }
  }, 1000);
}

// ---------- COMANDOS ----------
const SITES = {
  youtube: 'https://youtube.com',
  github: 'https://github.com',
  discord: 'https://discord.com/app',
  spotify: 'https://open.spotify.com',
  gmail: 'https://mail.google.com',
  whatsapp: 'https://web.whatsapp.com',
  instagram: 'https://instagram.com',
  netflix: 'https://netflix.com',
  figma: 'https://figma.com',
  twitch: 'https://twitch.tv',
};8

// ====== SUAS PLAYLISTS ======
// nome que você vai falar  →  ID da playlist (veja como pegar o ID nas instruções)
const PLAYLISTS = {
  'mix': '6QPve5RajPSBzwdBz3Ukeh',
  'estranho': '5ORsvI5ThmZw7PS1NTvZaB',
  'mai trek': '2Acq35naPJlKsiXT6L1vd7',
};
// =============================

async function abrirPlaylist(nome, id) {
  try {
    const uri = `spotify:playlist:${id}`;
    const resp = await fetch(`http://127.0.0.1:5000/spotify?uri=${encodeURIComponent(uri)}`);
    if (!resp.ok) throw new Error((await resp.json()).erro);
    falar(`Abrindo a playlist ${nome}.`);
  } catch (erro) {
    log('não consegui abrir o Spotify: ' + erro.message, 'erro');
    falar('Não consegui abrir o Spotify. O servidor está ligado?');
  }
}

const PIADAS = [
  'Por que o programador foi ao médico? Porque estava com um bug no sistema.',
  'Existem 10 tipos de pessoas: as que entendem binário e as que não entendem.',
  'O JavaScript foi ao terapeuta. Disse que ninguém entende o this dele.',
  'Eu ia contar uma piada sobre UDP, mas talvez ela não chegue até você.',
  'Meu código funciona e eu não sei por quê. Meu código não funciona e eu também não sei por quê.',
];

const sorteio = lista => lista[Math.floor(Math.random() * lista.length)];

// "dez" → 10, "5" → 5
const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, 'três': 3, tres: 3, quatro: 4, cinco: 5,
  seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30 };
function lerNumero(palavra) {
  if (!palavra) return NaN;
  return NUMEROS[palavra] ?? parseFloat(palavra.replace(',', '.'));
}

function diasAte(mes, dia) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  let alvo = new Date(hoje.getFullYear(), mes - 1, dia);
  if (alvo < hoje) alvo.setFullYear(alvo.getFullYear() + 1);
  return Math.round((alvo - hoje) / 86400000);
}

function executarComando(texto) {
  const t = texto.toLowerCase();
  log(texto, 'user');

  // --- conversa ---
  // cumprimento: repete o que você disse e se coloca à disposição
  const cumprimento =
    t.match(/bom dia|boa tarde|boa noite|boa madrugada/) ||
    t.match(/^(oi+e?|olá|ola|e aí|eai|eae|fala|salve|opa|hey)(?=$|[\s,.!?])/);
  if (cumprimento) {
    const dito = cumprimento[0];
    return falar(`${dito[0].toUpperCase() + dito.slice(1)}. Como posso ajudar, meu senhor?`);
  }
  if (t.includes('quem sou eu')) {
    return falar('Você é Thiago Melo.');
  }
  if (t.includes('quem é você') || t.includes('seu nome')) {
    return falar('Sou o Mister Crow. Cuido do seu painel, das suas pesquisas e dos seus lembretes.');
  }
  if (t.includes('o que você faz') || t.includes('o que você sabe') || t.includes('ajuda') || t.includes('comandos')) {
    return falar('Posso dizer hora, data e clima, pesquisar, abrir sites, tocar música, anotar lembretes, ' +
      'fazer contas simples, marcar timers, jogar cara ou coroa, rolar dado e contar piadas.');
  }
  if (t.includes('obrigad') || t.includes('valeu')) {
    return falar(sorteio(['Disponha.', 'Sempre.', 'É para isso que estou aqui.']));
  }
  if (t.includes('como você está') || t.includes('tudo bem')) {
    return falar('Funcionando perfeitamente. Já você, eu não sei, mas espero que esteja bem.');
  }
  if (t.includes('piada')) return falar(sorteio(PIADAS));

  // --- sorte ---
  if (t.includes('cara ou coroa')) return falar(`Deu ${sorteio(['cara', 'coroa'])}.`);
  if (t.includes('dado')) return falar(`Saiu ${1 + Math.floor(Math.random() * 6)}.`);
  if (t.includes('número aleatório') || t.includes('numero aleatorio')) {
    return falar(`Seu número é ${1 + Math.floor(Math.random() * 100)}.`);
  }

  // --- contas: "quanto é 8 vezes 7" ---
  const conta = t.match(/(\S+)\s+(mais|menos|vezes|x|dividido por)\s+(\S+)/);
  if (conta && (t.includes('quanto') || t.includes('calcul'))) {
    const a = lerNumero(conta[1]), b = lerNumero(conta[3]);
    if (!isNaN(a) && !isNaN(b)) {
      const op = conta[2];
      if (op.startsWith('dividido') && b === 0) return falar('Dividir por zero? Nem eu me arrisco.');
      const r = op === 'mais' ? a + b : op === 'menos' ? a - b
        : op.startsWith('dividido') ? a / b : a * b;
      return falar(`Dá ${Number(r.toFixed(2)).toLocaleString('pt-BR')}.`);
    }
  }

  // --- datas ---
  if (t.includes('natal')) return falar(`Faltam ${diasAte(12, 25)} dias para o Natal.`);
  if (t.includes('ano novo') || t.includes('fim do ano')) {
    return falar(`Faltam ${diasAte(1, 1)} dias para o ano novo.`);
  }

  // --- timer: "timer de 10 minutos" ---
  const timer = t.match(/(timer|cronômetro|cronometro|alarme).*?(\S+)\s+minuto/);
  if (timer) {
    const min = lerNumero(timer[2]);
    if (!isNaN(min)) {
      iniciarFoco(min);
      return falar(`Timer de ${min} minutos iniciado.`);
    }
  }
  if (t.includes('parar') && (t.includes('foco') || t.includes('timer'))) {
    clearInterval(intervaloFoco);
    document.getElementById('timer').textContent = '25:00';
    return falar('Timer parado.');
  }

  // --- playlist: "tocar playlist treino" / "abre minha playlist favoritas" ---
  if (t.includes('playlist')) {
    const nome = Object.keys(PLAYLISTS).find(n => t.includes(n));
    if (nome && PLAYLISTS[nome] !== 'COLE_O_ID_AQUI') return abrirPlaylist(nome, PLAYLISTS[nome]);
    if (nome) return falar(`A playlist ${nome} ainda não foi configurada.`);
    return falar(`Suas playlists são: ${Object.keys(PLAYLISTS).join(', ')}.`);
  }

  // --- música: "tocar Arctic Monkeys" ---
  if (t.startsWith('tocar') || t.startsWith('toca')) {
    const musica = texto.replace(/^toca(r)?/i, '').trim();
    window.open(`https://open.spotify.com/search/${encodeURIComponent(musica)}`, '_blank');
    return falar(`Procurando ${musica} no Spotify.`);
  }

  // --- lembretes ---
  if (t.includes('ler lembretes') || t.includes('meus lembretes') || t.includes('quais lembretes')) {
    return falar(notas.length
      ? `Você tem ${notas.length} lembrete${notas.length > 1 ? 's' : ''}: ${notas.join('. ')}.`
      : 'Nenhum lembrete por enquanto.');
  }

  if (t.includes('que horas') && !/\b(no|na|em|lá|la)\b/.test(t)) {
    return falar(`São ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`);
  }
  if (t.includes('que dia') || t.includes('data de hoje')) {
    return falar(`Hoje é ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}.`);
  }
  if (t.includes('tempo') || t.includes('clima')) {
    return falar(climaAtual
      ? `Agora está ${climaAtual.temp} graus, com ${climaAtual.cond}.`
      : 'Ainda não consegui buscar o clima.');
  }
  if (t.startsWith('pesquisar') || t.startsWith('pesquisa')) {
    const termo = t.replace(/^pesquisa(r)?/, '').trim();
    window.open(`https://www.google.com/search?q=${encodeURIComponent(termo)}`, '_blank');
    return falar(`Pesquisando ${termo}.`);
  }
  if (t.startsWith('abrir') || t.startsWith('abre')) {
    const site = Object.keys(SITES).find(s => t.includes(s));
    if (site) {
      window.open(SITES[site], '_blank');
      return falar(`Abrindo ${site}.`);
    }
    return falar('Esse site eu ainda não conheço.');
  }
  if (t.includes('modo foco')) {
    iniciarFoco(25);
    return falar('Modo foco ativado. Vinte e cinco minutos, começando agora.');
  }
  if (t.startsWith('anotar') || t.startsWith('anota')) {
    const nota = texto.replace(/^anota(r)?/i, '').trim();
    notas.push(nota);
    mostrarNotas();
    return falar('Anotado.');
  }
  if (t.includes('limpar lembretes')) {
    notas = [];
    mostrarNotas();
    return falar('Lembretes apagados.');
  }
  if (t.includes('esquecer conversa') || t.includes('nova conversa')) {
    historico = [];
    return falar('Pronto, começando do zero.');
  }

  // nenhum comando reconhecido: pergunta para a IA
  perguntarIA(texto);
}

// ---------- RECONHECIMENTO DE VOZ ----------
const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;

if (Reconhecimento) {
  rec = new Reconhecimento();
  rec.lang = 'pt-BR';
  rec.interimResults = false;
  rec.onstart = () => definirEstado('ouvindo');
  rec.onresult = e => executarComando(e.results[0][0].transcript);
  rec.onerror = e => { log(e.error, 'erro'); definirEstado('ocioso'); };
  rec.onend = () => {
    const tocando = audioAtual && !audioAtual.paused;
    if (!speechSynthesis.speaking && !tocando) definirEstado('ocioso');
  };
} else {
  log('Seu navegador não tem reconhecimento de voz. Use Chrome ou Edge.', 'erro');
}

function ouvir() {
  if (!rec) return;
  speechSynthesis.cancel();
  if (audioAtual) audioAtual.pause();
  try { rec.start(); } catch { /* já estava ouvindo */ }
}

document.getElementById('mic').addEventListener('click', ouvir);

// Segurar ESPAÇO para falar
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && !e.repeat) { e.preventDefault(); ouvir(); }
});
document.addEventListener('keyup', e => {
  if (e.code === 'Space') rec?.stop();
});

log('Sistema iniciado. Clique em FALAR ou segure ESPAÇO.');
