# Animações 3D (Blender)

Fontes das três animações da vitrine "Mercado em 3D" da página inicial (`components/home/MarketCinema.tsx`).
Ilustrações: não representam cotações reais.

| Cena | Script | Saída |
|---|---|---|
| Bolsa em movimento (candles) | `scene_candles.py` | `public/media/bolsa-infinita.*` |
| Juros sobre juros (moedas) | `scene_coins.py` | `public/media/juros-compostos.*` |
| Capital sem fronteiras (planeta) | `scene_globe.py` | `public/media/fluxo-global.*` |
| Carteira em fatias (recriação em 1600×900 da animação enviada pelo dono; metal com varredura holográfica, etiquetas e engrenagem da Monixing) | `scene_wallet.py` | `public/media/carteira-fatias.*` (cabeçalho de /carteira) |
| Robô assistente com a identidade do site (contas com dúvida chegam, ele lê, resolve e empilha; precisa de `pip install fonttools` e de `node_modules` para as fontes) | `scene_robot.py` | `public/media/robo-assistente.*` (cabeçalho de /agente) |
| Termômetro (indicadores) | `scene_gauge.py` | `public/media/termometro.*` (cabeçalho de /indicadores) |
| Cofre com escudo (gestão) | `scene_vault.py` | `public/media/cofre.*` (cabeçalho de /gestao) |
| Radar de oportunidades (feixe acende pontos por classe: renda fixa, ações, FIIs, cripto) | `scene_radar.py` | `public/media/radar.*` (cabeçalho de /oportunidades) |
| Edição diária (páginas entrando no envelope) | `scene_edition.py` | `public/media/edicao-diaria.*` (cabeçalho de /newsletter) |

As cenas nos cabeçalhos das páginas são ilustrações decorativas (`aria-hidden`), não dados; com "reduzir movimento"
fica só o pôster. `MX_RES_PCT=75` renderiza em 960×540 (usado em FinAgent, termômetro, cofre, radar e edição diária).

Cada cena tem 96 quadros (4 s a 24 fps, 1280×720) e fecha um loop perfeito.

```bash
python3.13 -m venv venv && ./venv/bin/pip install bpy==5.3.1   # Blender oficial como módulo, com OpenImageDenoise
./venv/bin/python scene_candles.py quadros 1 1 --preview      # um quadro de teste em baixa resolução
./venv/bin/python scene_candles.py quadros                    # todos os quadros (Cycles na CPU, ~20 s por quadro)
./encode.sh quadros bolsa-infinita                            # WebM (VP9), MP4 (H.264) e pôster JPG em public/media
```

Cada cena ilustra o propósito da página onde aparece; as moedas (juros compostos) ficam na vitrine da página inicial, ligadas às ferramentas.
