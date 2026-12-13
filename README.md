# 🎙️ Alfred: Assistente Pessoal por Voz

Painel web com um assistente de voz que **ouve, pensa e responde em voz alta**. Ele roda direto no seu computador, com **IA local (Ollama)**, voz neural em português e busca na internet.

O visual é uma central de comando escura, e o "rosto" do assistente é uma esfera de partículas em 3D, desenhada em tempo real no canvas, que reage quando ele está ouvindo, pensando ou falando.

<!-- Coloque aqui um print ou GIF do painel funcionando -->
<!-- ![Painel Alfred](./preview.gif) -->

---

## ✨ Funcionalidades

- 🗣️ **Comando de voz** pelo navegador (Web Speech API)
- 🔊 **Voz neural em português** com Edge TTS, e a voz do navegador como plano B
- 🧠 **IA local e gratuita** com Ollama: conversa, tira dúvidas e lembra do contexto
- 🌐 **Busca na internet** para perguntas sobre notícias e fatos atuais (DuckDuckGo)
- 🌦️ **Clima em tempo real** pela localização (Open-Meteo)
- 🎵 **Abre playlists no app do Spotify** por comando de voz
- 📝 **Lembretes** salvos no navegador (localStorage)
- ⏱️ **Modo foco (Pomodoro)** e timers personalizados
- 🌀 **Rosto animado em 3D** feito do zero com Canvas 2D, com estados de ocioso, ouvindo, pensando e falando

---

## 🛠️ Tecnologias

| Parte | Tecnologia |
|---|---|
| Interface | HTML, CSS, JavaScript puro |
| Animação | Canvas 2D (projeção 3D feita à mão) |
| Reconhecimento de voz | Web Speech API |
| Servidor local | Python + Flask |
| Voz | Edge TTS (`pt-BR-AntonioNeural`) |
| Inteligência artificial | Ollama (modelo `qwen3.5:4b`) |
| Busca na internet | DDGS (DuckDuckGo) |
| Clima | API Open-Meteo |

---

## 🧩 Como funciona

```
 Você fala
    │
    ▼
 Reconhecimento de voz (navegador)
    │
    ├──► Comando conhecido? (horas, clima, timer, playlist...)
    │         └──► resposta instantânea
    │
    └──► Pergunta livre
              ├──► precisa de info atual? ──► busca na internet (servidor Python)
              └──► IA local (Ollama) gera a resposta
                        │
                        ▼
              Edge TTS transforma em voz (servidor Python)
                        │
                        ▼
                 Alfred responde 🔊
```

---

## 🚀 Como rodar

### Pré-requisitos
- [Python 3](https://www.python.org/downloads/)
- [Ollama](https://ollama.com)
- Navegador **Chrome** ou **Edge** (por causa do reconhecimento de voz)
- VS Code com a extensão **Live Server**

### Passo a passo

**1. Clone o repositório**
```bash
git clone https://github.com/thiagomelopessoa/alfred.git
cd alfred
```

**2. Instale as dependências do Python**
```bash
pip install edge-tts flask flask-cors ddgs
```

**3. Baixe o modelo de IA**
```bash
ollama pull qwen3.5:4b
```

**4. Inicie o servidor local** (deixe o terminal aberto)
```bash
python servidor.py
```

**5. Abra o painel**
No VS Code, clique com o botão direito no `index.html` → **Open with Live Server**. Permita o uso do microfone quando o navegador pedir.

> Sem o servidor Python ou o Ollama, o painel continua funcionando: os comandos básicos respondem com a voz do navegador.

---

## 💬 Exemplos de comandos

| Fale... | O Alfred... |
|---|---|
| "Que horas são?" | diz a hora |
| "Como está o tempo?" | diz a temperatura e o clima |
| "Pesquisar receita de bolo" | abre a pesquisa no Google |
| "Abrir YouTube" | abre o site |
| "Tocar playlist mix" | abre a playlist no app do Spotify |
| "Timer de 10 minutos" | inicia um timer |
| "Modo foco" | inicia um Pomodoro de 25 minutos |
| "Anotar comprar café" | salva um lembrete |
| "Quanto é 8 vezes 7?" | faz a conta |
| "Quem ganhou o jogo ontem?" | pesquisa na internet e resume |
| "O que é uma API?" | responde com a IA local |
| "Ajuda" | lista o que ele sabe fazer |

---

## 🎨 Personalização

- **Rosto:** edite o bloco `CONFIG_ROSTO` em `rosto.js` (cor, brilho, quantidade de partículas, velocidade, falhas visuais).
- **Voz:** altere `VOZ`, `TOM` e `VELOCIDADE` em `servidor.py`. Para ver todas as vozes disponíveis, rode `python -m edge_tts --list-voices`.
- **Personalidade da IA:** edite a constante `PERSONALIDADE` em `script.js`.
- **Modelo de IA:** troque `MODELO_IA` em `script.js` por qualquer modelo do Ollama.
- **Playlists:** adicione os IDs das suas playlists no objeto `PLAYLISTS` em `script.js`.
- **Novos comandos:** adicione um `if` dentro de `executarComando()` em `script.js`.

---

## 📁 Estrutura

```
alfred/
├── index.html     # estrutura do painel
├── style.css      # visual (tema escuro)
├── rosto.js       # animação 3D da esfera de partículas
├── script.js      # comandos, voz, IA, busca e lógica do painel
└── servidor.py    # servidor local: voz (Edge TTS), busca e Spotify
```

---

## ⚠️ Limitações

- A IA roda localmente com um modelo pequeno: ela é rápida e gratuita, mas pode errar. Informações importantes devem ser conferidas.
- A busca na internet usa os resumos dos resultados, então a resposta depende da qualidade deles.
- A abertura do Spotify por comando usa `os.startfile` e funciona apenas no **Windows**.
- O reconhecimento de voz depende do navegador (Chrome ou Edge) e de conexão com a internet.

---

## 🗺️ Próximos passos

- [ ] Ativação por palavra-chave ("Alfred...")
- [ ] Integração com a API do Spotify (tocar, pausar e mostrar a música atual)
- [ ] Versão desktop, que abre programas do computador por comando de voz
- [ ] Rotinas personalizadas (ex: "hora de programar" abre todas as ferramentas de uma vez)

---

## 👨‍💻 Autor

Feito por **Thiago Melo**.

[![GitHub](https://img.shields.io/badge/GitHub-thiagomelopessoa-181717?logo=github)](https://github.com/thiagomelopessoa)
