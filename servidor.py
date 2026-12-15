"""
Servidor de voz do Mister Crow (Edge TTS)
Rode com:  py servidor.py
Deixe o terminal aberto enquanto usa o painel.
"""
import asyncio
import os
import re
import edge_tts
from flask import Flask, request, Response, jsonify
from flask_cors import CORS
from ddgs import DDGS

app = Flask(__name__)
CORS(app)  # deixa o painel (Live Server) acessar este servidor

# ====== CONFIGURAÇÃO DA VOZ ======
VOZ = "pt-BR-AntonioNeural"
TOM = "-45Hz"         # mais negativo = mais grave e sombrio
VELOCIDADE = "-12%"   # mais lento = mais macabro
# =================================


async def gerar_audio(texto):
    fala = edge_tts.Communicate(texto, VOZ, rate=VELOCIDADE, pitch=TOM)
    audio = b""
    async for parte in fala.stream():
        if parte["type"] == "audio":
            audio += parte["data"]
    return audio


@app.route("/falar")
def falar():
    texto = request.args.get("texto", "").strip()
    if not texto:
        return Response("texto vazio", status=400)
    try:
        audio = asyncio.run(gerar_audio(texto))
        return Response(audio, mimetype="audio/mpeg")
    except Exception as erro:
        print("Erro ao gerar voz:", erro)
        return Response("erro ao gerar voz", status=500)


@app.route("/buscar")
def buscar():
    """Pesquisa na internet e devolve os primeiros resultados em texto."""
    termo = request.args.get("q", "").strip()
    tipo = request.args.get("tipo", "geral")  # "geral" ou "noticias"
    if not termo:
        return jsonify(resultados=[])
    try:
        with DDGS() as busca:
            if tipo == "noticias":
                itens = busca.news(termo, region="br-pt", max_results=5)
            else:
                itens = busca.text(termo, region="br-pt", max_results=5)
        resultados = [
            {
                "titulo": i.get("title", ""),
                "resumo": i.get("body", ""),
                "data": i.get("date", ""),
                "fonte": i.get("source", "") or i.get("href", ""),
            }
            for i in itens
        ]
        return jsonify(resultados=resultados)
    except Exception as erro:
        print("Erro na busca:", erro)
        return jsonify(resultados=[], erro=str(erro)), 500


@app.route("/spotify")
def abrir_spotify():
    """Abre o app do Spotify direto numa playlist (ex: spotify:playlist:ID)."""
    uri = request.args.get("uri", "").strip()
    # por segurança, só aceita links do Spotify
    if not re.fullmatch(r"spotify:(playlist|album|track|artist):[A-Za-z0-9]+", uri):
        return jsonify(ok=False, erro="link do Spotify inválido"), 400
    try:
        os.startfile(uri)  # abre o app do Spotify (Windows)
        return jsonify(ok=True)
    except Exception as erro:
        print("Erro ao abrir o Spotify:", erro)
        return jsonify(ok=False, erro=str(erro)), 500


if __name__ == "__main__":
    print("Servidor de voz do Mister Crow rodando em http://127.0.0.1:5000")
    app.run(port=5000)
