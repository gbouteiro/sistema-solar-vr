# Sistema Solar na Palma da Mão

Exposição interativa de museu de ciência em **A-Frame** (WebXR): explora o sistema solar e responde a
um quiz **com gestos das mãos captados pela webcam** — sem teclado nem rato. Alternativas: telemóvel
(giroscópio + toque) e comandos de voz. Planetas, céu e som são **gerados por código**.

Trabalho prático **IEU 2627 06 — VR(AR) Interaction Assignment**
Mestrado em Engenharia Informática · IPVC-ESTG · 2026/2027

> 🚧 Em desenvolvimento. Ver o plano em [`PLANO.md`](PLANO.md).

## Documentação do projeto
- [`PLANO.md`](PLANO.md) — conceito, casos de uso, tecnologias, divisão de tarefas e calendário
- [`AGENTS.md`](AGENTS.md) — regras de colaboração (humanos e agentes de IA)
- [`docs/CONTRATOS.md`](docs/CONTRATOS.md) — eventos e APIs entre módulos
- [`docs/fases/`](docs/fases/) — ficha detalhada de cada fase
- [`docs/registo-ia.md`](docs/registo-ia.md) — o que foi feito com ajuda de IA

## Correr localmente
```bash
python3 -m http.server 8000   # ou: npx serve
# abrir http://localhost:8000 (a webcam exige localhost ou HTTPS)
```

## Tecnologias
A-Frame 1.8.0 · MediaPipe Tasks Vision 1.4.0 (HandLandmarker) · tone.js 15.1.22 · Web Speech API
