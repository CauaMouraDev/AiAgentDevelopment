# Animações 3D (Blender)

Fontes das animações dos cabeçalhos das páginas e da vitrine "Mercado em 3D" da página inicial (`components/home/MarketCinema.tsx`).
Ilustrações: não representam cotações reais.

| Cena | Script | Saída |
|---|---|---|
| Bolsa em movimento (candles) | `scene_candles.py` | `public/media/bolsa-infinita.*` |
| Juros sobre juros (moedas) | `scene_coins.py` | `public/media/juros-compostos.*` |
| Capital sem fronteiras (planeta) | `scene_globe.py` | `public/media/fluxo-global.*` |
| Carteira em fatias (recriação em 1600×900 da animação enviada pelo dono; metal com varredura holográfica, etiquetas, moeda de R$ girando no centro e engrenagem da Monixing) | `scene_wallet.py` | `public/media/carteira-fatias.*` (cabeçalho de /carteira) |
| Moedas da carteira (resposta ao clique na moeda: o círculo enche e transborda; começa e termina no quadro 1 da cena acima; queda simulada com física) | `scene_wallet_burst.py` | `public/media/carteira-moedas.*` (`components/fx/WalletCinema.tsx`) |
| Robô assistente com a identidade do site (contas com dúvida chegam, ele lê, resolve e empilha; precisa de `pip install fonttools` e de `node_modules` para as fontes) | `scene_robot.py` | `public/media/robo-assistente.*` (cabeçalho de /agente) |
| O encaixe certo: opções de formatos diferentes testadas em "Seu objetivo" | `scene_match.py` | `public/media/encaixe-certo.*` (cabeçalho de /investimentos) |
| Notícias que mexem com o mundo: cartões por assunto orbitam o globo e mandam sinais | `scene_news.py` | `public/media/noticias-globo.*` (cabeçalho de /noticias) |
| Do zero ao avançado: escada que sai de um livro até o capelo | `scene_steps.py` | `public/media/escada-saber.*` (cabeçalho de /indicadores) |
| A conta na sua frente: calculadora resolve 1000 × 1,1 = R$ 1.100 | `scene_calc.py` | `public/media/calculadora.*` (cabeçalho de /ferramentas) |
| Bolso furado que a engrenagem da Monixing conserta | `scene_pocket.py` | `public/media/bolso-consertado.*` (cabeçalho de /gestao) |
| A edição de todo dia: a folha sai do envelope e o relógio dá a volta | `scene_daily.py` | `public/media/edicao-envelope.*` (cabeçalho de /newsletter) |
| O que está no radar: a varredura faz surgir cada classe | `scene_scope.py` | `public/media/radar-classes.*` (cabeçalho de /oportunidades) |

As cenas nos cabeçalhos das páginas são ilustrações decorativas (`aria-hidden`), não dados; com "reduzir movimento"
fica só o pôster. `MX_RES_PCT=75` renderiza em 960×540 (usado em FinAgent).

Cada cena tem de 96 a 120 quadros (4 a 5 s a 24 fps, 1280×720 ou 1600×900) e fecha um loop perfeito.
As peças comuns do estilo holográfico (metal com varredura, etiquetas, mostrador, engrenagem, fontes) ficam em `holo.py`.

```bash
python3.13 -m venv venv && ./venv/bin/pip install bpy==5.3.1   # Blender oficial como módulo, com OpenImageDenoise
./venv/bin/python scene_candles.py quadros 1 1 --preview      # um quadro de teste em baixa resolução
./venv/bin/python scene_candles.py quadros                    # todos os quadros (Cycles na CPU, ~20 s por quadro)
./encode.sh quadros bolsa-infinita                            # WebM (VP9), MP4 (H.264) e pôster JPG em public/media
```

Cada cena ilustra o propósito da página onde aparece; as moedas (juros compostos) ficam na vitrine da página inicial, ligadas às ferramentas.

O pôster é o primeiro quadro do vídeo. Em `encaixe-certo` (56), `calculadora` (72), `bolso-consertado` (100) e `escada-saber` (70) o ciclo
foi girado antes de codificar, para começar no quadro indicado: assim quem usa "reduzir movimento" vê o desfecho da cena.
