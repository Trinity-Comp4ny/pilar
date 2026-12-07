# Leitor de plantas DWG/DXF: regras aprendidas

Motor: `scripts/leitor-de-projetos/ferramentas/plantas_dwg/` (Python 3.14, ezdxf, shapely, scipy).
Dados (obras e resultados) ficam fora do Git, em `~/Documents/pilar-biblioteca` (ou `LEITOR_DADOS`).

Este arquivo é a memória do motor: cada regra abaixo veio de um erro real numa obra de teste.
Regra nova entra aqui na hora, com a obra que a provou.

## Princípios

1. **A área escrita pelo arquiteto é a verdade.** A área medida no desenho só sinaliza:
   até 3% confere, 3 a 8% revisar, acima de 8% "o desenho não fecha".
2. **Nada de geometria forçada nem recorte manual por obra.** Toda regra vale para qualquer arquivo.
3. **Inferido não é medida.** Contorno deduzido (delimitação por evidência) aparece separado,
   com confiança, e nunca entra como área medida.
4. **Uma obra por vez.** O motor é pesado (polygonize, buffers); rodar em paralelo derruba a máquina.
5. **Rastreio sempre.** Cada etapa grava um evento (`eventos` no JSON). Erro silencioso é proibido.

## Pipeline (avaliar.py)

| Etapa | O que faz | Regras que vieram de erro |
|---|---|---|
| Leitura | LINE, LWPOLYLINE, POLYLINE, ARC, blocos explodidos (até 3 níveis), TEXT/MTEXT | DIMASSOC gera aviso do ezdxf: ignorar |
| Rótulos | texto com área (`m²`) vira cômodo; nome vem do texto acima | `\U+00C3` decodificado; linha de quadro de áreas (`PISCINA:.....`) descartada; sufixo `A=...` removido; rótulo só com área pega o nome mais próximo ou "(sem nome)" (307, 346) |
| Grupos | rótulos agrupados por proximidade (prancha/pavimento) | grupo com menos de 4 rótulos é pulado e registrado |
| Camadas | busca gulosa: parte de camadas "parede", "limpas" ou todas; tira uma camada por vez se aumentar os acertos ≤3% | orçamento de 240 s; reusa as camadas do grupo anterior se fecharem ≥80% (262); EIXO, paisagismo e cota podem entrar e atrapalham |
| Faces | polygonize das camadas com vão 0, 12 e 45 cm | STRtree para busca; cache por (camadas, vão) |
| Cômodo | melhor entre face, face com furo preenchido (mobília), composição de faces vizinhas | o polígono exportado é a geometria que deu a melhor medida, não a primeira (307: Sala de TV 125 m²) |
| Espaço aberto | face única com 2+ rótulos cuja soma bate ±5% | |
| Delimitação por evidência | quem passa de 8%: crescimento em grade a partir do rótulo, parado por parede e vizinho fechado, com orçamento da área escrita | ver abaixo |
| Repetição | mesmo nome e área em vários lugares: vale a cópia que melhor fecha | 254, 262 (planta copiada em outra prancha) |

## Delimitação por evidência (delimitar.py)

- Casca (envelope) em grade: paredes engordadas 1,2 m, miolo preenchido, emagrecida 0,9. Fazer isso em
  polígono (`unary_union` + buffer) com 5 mil linhas levou 5 a 10 min no 262; em grade leva 1 s.
- Paredes para a casca e o bloqueio excluem camadas de eixo, paisagismo, cota, texto, hachura, vegetação.
- Confiança = fração do contorno que encosta em parede ou vizinho; `atingido` = fração da área escrita alcançada.
- Segunda passada quando o cômodo ficou "encaixotado" (confiança ≥0,9 e atingido <0,8): refaz só com
  parede de face dupla. Classificação de linha:
  - **parede**: par paralelo a 4–45 cm cobrindo ≥40% do comprimento;
  - **degrau**: ≥3 distâncias paralelas distintas com passos de 18–36 cm (307: escada saiu de 20% para 100%);
  - **solta**: o resto (eixo, divisa, bancada).
- Sem nenhuma parede dupla, a segunda passada não roda (346 quebrava).

## Limites conhecidos (abertos)

- Área externa sem casca (Salão 152 m² do 321, piscina e varanda do 346): não há parede que feche.
- Rótulo longe do cômodo (323 Living 8,96 vs 18,8).
- Área de eixo ou bruta (254 Salas I–IV ~80%): categoria própria, não erro de leitura.
- Pé-direito vem só de texto; falta ler cota de corte.
- 3D por pavimento ainda não empilha.

## Desempenho (máquina do dono, uma obra por vez)

| Obra | Linhas | Rótulos | Tempo |
|---|---|---|---|
| 262 | 18,7 mil | 38 | 3 min (era 9) |
| 346 | 1,5 milhão | 7 | 41 s |
| 334 | 72 mil | 20 | busca de camadas ~200 s |

## Raio-X da obra (todas as disciplinas num referencial só)

Objetivo do dono (04/12/2026): ver a obra inteira, da estrutura às instalações e ao acabamento, e responder
perguntas de campo como "posso furar esta parede?". Ver [instalacoes.py], [estrutura.py], [registro.py], [raiox.py].

| Peça | Regra | Origem |
|---|---|---|
| Biblioteca | zips das obras em Downloads → `~/Documents/pilar-biblioteca/obras/<n>/` com as pastas de disciplina; `inventario.py` classifica disciplina, pavimento, prancha (planta/detalhe) e revisão vigente | 27 obras, 349 DWG, 19 IFC |
| Tubulação (Revit) | corpo do tubo é HATCH; a cor diz o sistema (vermelho água quente, azul água fria). A linha "_Em vista_" vem sem cor e herda o sistema do trecho colorido mais próximo (até 60 cm), propagando pela rede | 251 HID |
| Eletroduto (Revit) | camada Conduites; tipo de linha "Dash" = piso, "Dash dot" = teto | 251 ELE |
| Peças | bloco pelo nome: quadro, caixa, ralo, registro, chuveiro, torneira, luminária, tomada; TAG não é peça | 251 |
| Fundo | a arquitetura vem como bloco (xref "LIMPO"); vira base, não instalação; legenda, quadro de cargas e carimbo fora da caixa da planta são cortados | 251 |
| Registro | cada prancha traz a arquitetura de fundo em lugar e giro diferentes: testa 4 giros e espelho, translação por votação dos deslocamentos, confere quantos pontos caem sobre a referência; abaixo de 35% não sobrepõe | 251: elétrica sobre hidráulica 86 a 95% |
| Pavimento sem nome | prancha sem TER/SUP/COB no nome vai para o pavimento em que encaixa melhor | 251 ELE-001 a 006 |
| Arquitetura com pavimentos lado a lado | registra contra cada pavimento; cada cômodo vai para o pavimento em que cai dentro da planta depois do encaixe | 251: 11 térreo, 8 superior |
| Revisões | mesmo cômodo em duas revisões do arquivo: fica um | 251 R00 e R01 |
| Polygonize com vão | acima de 25 mil linhas, sem a variante de vão (travava mais de 30 min) | 334 |

Pendências do Raio-X: estrutura em DWG ainda lê pouco (as pranchas de forma usam camadas variadas; IFC de
estrutura cobre melhor), 3D por pavimento, quadro de cargas (circuitos) como tabela, IFC no mesmo referencial.
| Estrutura TQS | camadas "FO-Pilares", "FO-Vigas", "FO-Textos dos pilares"; o cabeçalho diz mm mas o desenho está em m: a escala sai do lado típico do pilar (14 a 100 cm); o nome vem do texto da camada de texto do pilar/viga (P6, VB2, E3); estaca é círculo na camada de fundação | 276 EST-01-FOR: 50 pilares, 205 vigas, 67 estacas |
| IFC | `ifc_raiox.py`: parede, porta, janela, ambiente (nome, área do Pset, pé-direito), acabamento (IfcCovering por tipo), telhado, pilar, viga, laje, fundação, tubo, eletroduto, peças; sistema do tubo pelo IfcSystem ou pelo nome. IFC2X3 do Revit chama tubo de IfcFlowSegment/IfcFlowFitting: o nome do tipo separa tubo de eletroduto | 346 HID: 2.974 trechos em 10 níveis, água fria e quente pelo sistema do modelo |

### Pavimento pelo título da prancha e arquitetura sem área (04/12/2026)

| Peça | Regra | Origem |
|---|---|---|
| Título da prancha | `titulos.py`: texto que COMEÇA por PLANTA, FORMA, LOCAÇÃO, PAVIMENTO, TÉRREO, SUPERIOR, COBERTURA, MEZANINO; fora: PROJ./PROJEÇÃO, TERÇA, ARMÁRIO, INCLINADA, BEIRAL, CHUMBADOR (são anotação dentro da planta). O maior texto ganha | 308, 321, 309 |
| Ordinal | na mesma prancha, "1º PAVIMENTO" é o térreo quando não há título de térreo; "2º" vira superior | 308 Demolir e Construir |
| Nível no título | "(+757,15)" vira a cota do pavimento | 321 ESMET |
| Vários pavimentos sem vão entre eles | cada parede vai para o título mais perto, preferindo o que está embaixo dela (o título fica sob a planta) | 308 |
| Arquitetura sem área escrita | o `avaliar.py` não confere nada e devolvia só aviso (sem parede). `paredes.py` lê parede (camada de parede, pena grossa `A_PENA 07`, esquadria `A_ESQ`) e o nome do ambiente pelo vocabulário; a área é MEDIDA pelo contorno fechado em volta do nome e aparece como "≈ m² (medida)", nunca como área declarada | 308 (67 ambientes), 362, 309 |
| Escala sem área | distância típica entre nomes de ambiente vizinhos (2 a 15 m); o $INSUNITS mente (308 diz cm, desenha em m) | 308 |
| Sem título e sem encaixe | o pavimento leva o nome do arquivo sem código, fase e revisão ("garagem", "portaria"), não "planta N" | 309, 321 |
| Folha que não registra no pavimento | não some mais: vira "pavimento · arquivo" à parte | 308 |

### Raio-X em 3D (04/12/2026)

`raiox3d.js` (three.js 0.128 sob demanda, botão 3D do `raiox.html`):

| Peça | Regra |
|---|---|
| Pilha | DWG: só pavimento com nome de andar (térreo, superior, Nº pavimento, cobertura...), na cota padrão (inferior −3, térreo 0, superior 3, cobertura no topo). IFC: os pavimentos do modelo na cota do modelo; fica só o que está perto em planta e em cota (346 tem IFC com origem diferente) |
| Andares no mesmo referencial | `montar_raiox.py` registra cada andar contra o térreo (fachada e estrutura se repetem); sem registro, alinha pelo centro do desenho e a tela diz quais |
| Nomes IFC | cada disciplina exporta o seu nome de pavimento ("Terreo", "PAV. TÉRREO", "Térreo Iluminação e Tomadas"): normaliza para um só andar |
| Altura | IFC: z do modelo. DWG: convenção (eletroduto de teto no forro, de piso no contrapiso, água fria 30 cm abaixo do forro, esgoto 15 cm abaixo do piso) e a tela avisa que é estimada |
| Posso furar | toque na parede ou no piso do andar atual: ponto em 3D (altura do piso dita), distância 3D a tubo e eletroduto, em planta a pilar, e à viga no topo; mesmo raio e veredito da planta |

### Limpeza dos pavimentos (04/12/2026)

| Peça | Regra | Origem |
|---|---|---|
| Botão de pavimento | só andar (térreo, superior, Nº pavimento, cobertura...); o resto vai para "Outras pranchas" | 346, 238 |
| "andar · arquivo" sem encaixe | se a disciplina já está no andar, é revisão ou cópia e sai; se traz disciplina nova, fica como "andar · disciplina (sem encaixe)" | 251, 308 |
| Prancha sem conteúdo lido | só linha, sem cômodo, tubo, pilar ou peça: sai da lista (fica no rastreio como solta) | 346 ESCA, 275 ESMET |
| Nome curto | código vira "disciplina · folha 008" | 238 |
| Estouro de tempo | o estouro fica no cache (não espera 25 min a cada lote) e a arquitetura cai no leitor de parede | 245 |
| "GÁS 72" | rótulo de tubulação, não ambiente | 308 |

### Um visualizador só: Planta da Obra (04/12/2026)

Decisão do dono: tudo no artefato "Planta da Obra"; "Raio-X da obra" e "Duplex em 3D" deixam de ser mantidos.

| Peça | Regra |
|---|---|
| Dado | um formato de obra para toda fonte (`montar_raiox.py`): pavimentos, paredes, ambientes (nome, área declarada, área medida, pé-direito), estrutura, rotas por sistema, peças; cada item diz se veio do IFC, do DWG ou é estimado |
| IFC | modelo convertido para glTF fica em `pilar-biblioteca/ifc-modelos/<obra>/`; `glb_para_planta.py` tira dele a planta 2D e a ficha (área, pé-direito, volume, perímetro medidos no modelo) |
| Vistas | Planta (2D com camadas), Maquete 3D (parede cheia, só o andar escolhido), Raio-X (parede transparente, tubo com espessura, posso furar), Modelo IFC (geometria real com móvel, porta e janela; só quando há modelo) |
| Ficha do ambiente | igual nas quatro vistas; pé-direito sem dado aparece como "padrão 2,80 m: o desenho não diz"; contorno que não fechou mostra "vale a área escrita" |
| Duplicado | ambiente só com área medida em cima de um com área escrita é o mesmo: fica o escrito |

## Planta desenhada (padrão para o sistema)

Decisão do dono (04/12/2026): o sistema **desenha** a planta, não cola o DWG. Cada ambiente vira um polígono
fechado próprio, com nome, área declarada, pé-direito, volume e perímetro; é isso que permite tocar, somar,
conferir e levantar em 3D. O traço original fica só como camada de conferência.

- `desenhada.py`: leitura revisada (grade de 5 cm, célula = parede / fora / id do ambiente) vira o formato de
  obra. Usada na 251 para térreo e superior.
- `desenhar.py`: para todas as obras. Paredes lidas numa grade de 5 cm; cada ambiente é inundado a partir do nome,
  fechando vão de porta cada vez maior (0,45 / 0,7 / 0,95 m) até o contorno bater com a área escrita (até 8%).
  Não bateu: fica sem polígono, só o nome (tocável), "contorno não fechou: vale a área escrita". Nada forçado.
  Resultado nos testes: 251 21/21, 255 12/12, 262 18/18, 260 11/12, 323 24/27, 307 22/28, 309 19/27, 321 20/29.
- Lição: o contorno do `avaliar.py` vaza pela porta (espaço gourmet da 251 com 82% de erro). Fechar o vão em
  passos e aceitar só o que confere com a área escrita resolve a maioria sem geometria inventada.

## Planta da Obra: um visualizador só

`montar_raiox.py` gera o site (planta 2D, maquete 3D, Raio-X, modelo IFC) a partir dos resultados.
- Toque no 2D: o `pointerup` chega com alvo na figura (pointer capture), não no canvas; aceitar os dois.
- Maquete 3D: OrbitControls com amortecimento (precisa de laço de quadros), inclinação máxima ~85°, distância
  mínima/máxima pela caixa da obra.
- Pavimento inicial: térreo; sem térreo (condomínio só com edificações, 321), o de mais ambientes.
- Prancha solta ganha nome pelo conteúdo quando o arquivo não diz: código de elétrica (GER/IMP/LUM/TOM/ALM/LOG),
  vistas = "detalhes", rótulos "TV.nn" = paginação de piso, "APROVADO n PAV", "DEMOLIR". Sem etapa, revisão
  nem nome da obra.
- Arquivo de outro projeto na pasta da obra (acontece: pasta de cliente com projeto alheio, pasta do TQS com
  outro prédio): lista por obra em `outra_obra.json` na biblioteca local, fora do repo (nome de cliente não
  entra no repo público). Os arquivos não são apagados, só ficam fora da leitura.
- Modelo IFC: `glb_para_planta.py` tira do glTF a planta e a ficha de cada ambiente (área, pé-direito,
  volume medidos no modelo); `modelo.js` mostra a geometria real.

## Altura das instalações no DWG (instalacoes.py)

Sem IFC, a altura vem do que o próprio projeto escreve; a ficha sempre diz a fonte.
- Legenda da elétrica: linha "símbolo | descrição | H = 110 cm". A mesma descrição pode ter 3 alturas
  (baixa/média/alta; o símbolo muda): guarda o conjunto por tipo (tomada 30/110/230, interruptor 110, dados
  30/110/150/230). Lida em 206, 238, 251 e 275. O bloco de legenda (LEG20-E-Legenda-...) era contado como peça
  na planta; agora só serve para ler as alturas.
- Anotação solta "H=0,40m" (hidráulica): vai para o ponto mais perto.
- Eletroduto: traço "dash" = piso (no contrapiso), "dash dot" = teto (na laje); esgoto e pluvial = piso.
- Ponto elétrico da exportação Revit não vem como bloco: são traços nas camadas E-Eletr, E-Light, E-Data,
  E-Commu, E-Telep. Antes viravam "eletroduto"; agora os traços que se tocam viram um ponto (tomada, luminária,
  dados). Os símbolos da legenda caem fora no recorte pela planta de fundo.
- Ainda aberto: distinguir tomada baixa/média/alta pelo desenho do símbolo; interruptor sai como tomada (mesma
  camada E-Eletr); pranchas de elétrica que não encaixam na arquitetura ficam em "outras pranchas".

## Encaixe das disciplinas (registro.py)

- A prancha de instalação traz a arquitetura inteira de fundo (206: 17 mil traços com móveis e hachura) e a
  referência do pavimento só as paredes (700). Medir "quanto de B cai em A" dava 5% e a prancha virava solta.
  Agora, quando B é bem mais rico, mede "quanto das paredes de A o B cobre" (`cobertura`): 87-89% no térreo
  certo, 5% no errado. 206: as 4 pranchas de elétrica entraram no térreo e a da cobertura na cobertura.
- Planta desenhada (251): as instalações do DWG do mesmo pavimento entram nela por `cobertura` com 15 cm de
  tolerância (parede desenhada tem as duas faces na grade de 5 cm): 44%, visualmente certo.
- Sem arquitetura do pavimento não há o que encaixar (275 só tem elétrica; 238 só fundação e cobertura de
  arquitetura): essas pranchas seguem em "outras pranchas".
- Na planta, botões por disciplina (Arquitetura, Estrutura, Hidráulica, Elétrica) ligam e desligam todos os
  sistemas daquela disciplina, inclusive as peças.
