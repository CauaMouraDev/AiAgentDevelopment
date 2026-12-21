# Animações 3D (Blender)

Fontes das três animações da vitrine "Mercado em 3D" da página inicial (`components/home/MarketCinema.tsx`).
Ilustrações: não representam cotações reais.

| Cena | Script | Saída |
|---|---|---|
| Bolsa em movimento (candles) | `scene_candles.py` | `public/media/bolsa-infinita.*` |
| Juros sobre juros (moedas) | `scene_coins.py` | `public/media/juros-compostos.*` |
| Capital sem fronteiras (planeta) | `scene_globe.py` | `public/media/fluxo-global.*` |

Cada cena tem 96 quadros (4 s a 24 fps, 1280×720) e fecha um loop perfeito.

```bash
python3.13 -m venv venv && ./venv/bin/pip install bpy==5.3.1   # Blender oficial como módulo, com OpenImageDenoise
./venv/bin/python scene_candles.py quadros 1 1 --preview      # um quadro de teste em baixa resolução
./venv/bin/python scene_candles.py quadros                    # todos os quadros (Cycles na CPU, ~20 s por quadro)
./encode.sh quadros bolsa-infinita                            # WebM (VP9), MP4 (H.264) e pôster JPG em public/media
```
