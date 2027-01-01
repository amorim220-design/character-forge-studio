# Character Forge Studio · 0.4.1

Transforme um GLB humanoide estático em um personagem com esqueleto, sete movimentos e sprites transparentes. O processamento ocorre no navegador com WebGL 2. O arquivo original permanece intacto.

## Comece pelo HTML

Abra **CharacterForge-0.4.0.html** no Chrome com WebGL 2 habilitado. Se recebeu um ZIP, extraia-o primeiro. A edição completa já inclui o samurai estático, as gravações processadas e o detector de pose. O carregamento cria o esqueleto no próprio dispositivo. Não requer conta. Para um aparelho com pouca memória, a edição leve no ZIP omite a captura a partir de vídeos e mantém as cinco gravações de movimento.

1. Use **Importar GLB** para escolher um humanoide parado. O padrão inicia a caminhada. Arquivos que já incluem clipes preservam os movimentos originais.
2. Para ajustar antes da reprodução, marque **Ajustar juntas antes de animar** antes de importar. Depois da importação, use **Ajustar juntas por toque**. A vista frontal ajusta a largura e a altura. O perfil ajusta a profundidade e a altura. Arraste os pontos de ombro, cotovelo, punho, pescoço, quadril, joelho e tornozelo. **Confirmar esqueleto** recalcula os pesos e substitui os movimentos atuais. Exporte suas edições antes de recalcular.
3. Escolha o movimento abaixo do personagem. **Chão em movimento** controla as marcações de velocidade da prévia. O chão não entra nos sprites ou no GLB. Os clipes são no lugar. No jogo, mova o personagem pela distância indicada em forge.distances por ciclo, multiplicada pela escala. A reprodução automática depende do visualizador. No Godot, importe o GLB no projeto e use AnimationPlayer.
4. **Baixar GLB animado** inclui a malha, os materiais, os pesos, o esqueleto e os clipes. O samurai tem 36 ossos, dos quais 15 controlam os tecidos e cabelo. O perfil humanoide comum possui 21. O perfil específico separa as faces expostas da espada e do cabo e prende a peça à mão direita. O trecho da empunhadura fundido aos dedos permanece na mão. As regiões rígidas são estimadas, sem segmentação perfeita das peças fundidas.
5. A opção **Usar movimentos de reserva** troca as cinco gravações pelos movimentos procedurais. Defesa e impacto continuam procedurais em ambos os modos. Para alterar um modelo com perfil diferente, escolha a pose em **Ajustar esqueleto**.

## Gravações e autoria

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Conversão para BVH por Bruce Hahne. [Acervo](https://github.com/una-dinosauria/cmu-mocap/tree/09a07f54f3bbb58797325f009282d0b2048a2871/data) e [notas de uso](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt).

| Movimento | Tomada | Quadros originais a 120 Hz | Amostragem |
| --- | --- | --- | --- |
| Caminhada | 02_01 | 70–206 | 60 Hz |
| Corrida | 09_01 | 44–134 | 60 Hz |
| Salto | 16_01 | 32–272 | 60 Hz |
| Respiração | 140_07 | 80–560 | 30 Hz |
| Ataque | 02_07 | 958–1202 | 60 Hz |

A tomada de repouso registra variações posturais. Não há sensor respiratório. A gravação de espada fornece o gesto do corpo e das mãos. A inclinação da lâmina é estimada a partir da mão. O movimento das faixas e do cabelo continua sendo uma camada secundária procedural. Os movimentos tiveram filtragem, fechamento de ciclo, correção de apoio e adaptação das articulações às proporções do destino. O GLB não contém a malha dos atores de origem.

Para regenerar captures.json, coloque os cinco BVH originais numa pasta e execute `python tools/bake.py pasta` com NumPy e SciPy. Cada tomada inclui o hash SHA-256 do arquivo de entrada. O HTML incorpora os dados em tempo de compilação.

## Compilação e recursos adicionais

1. Execute `npm ci` e `npm run build` com Node.js 22. Abra `dist/CharacterForge.html` no Chrome ou Edge. Se já recebeu o HTML compilado, basta abri-lo.
2. Mantenha **Animar ao importar** marcado e use **Importar GLB**. Aguarde o cálculo da malha. O robô inicial é uma demonstração separada.
3. Escolha respiração, caminhada, corrida, salto, ataque, defesa ou impacto. Pause para selecionar um quadro ou reduza a velocidade para conferir o movimento.
4. Use **Mostrar ossos** e **Ajustar esqueleto** se a pose estiver incorreta. Escolha braços baixos, A, T ou o perfil específico do samurai com espada. Regule as alturas do ombro e quadril em relação ao corpo. Clique em **Gerar movimentos**. **Voltar ao modelo original** desfaz a aplicação.
5. Use **Baixar GLB animado** para obter o modelo normalizado com os sete clipes nas velocidades originais. A câmera, a rotação de visualização, os ossos desenhados e a velocidade de prévia não alteram esse arquivo.
6. Para sprites, escolha a câmera, ajuste o zoom e selecione a quantidade de quadros. A folha PNG contém um ciclo, da esquerda para a direita, de cima para baixo, sem repetir o quadro final. Grade e ossos auxiliares ficam fora da imagem. Para manter o mesmo tamanho entre movimentos, defina o mesmo zoom após selecionar cada clipe.

## Escopo e limites

- O cálculo automático usa proporções, conexões entre triângulos e distribuição de pesos entre até quatro ossos por vértice. A altura é normalizada para uma unidade. O movimento ocorre no lugar.
- Use um humanoide em pé, eixo Y para cima, centrado, com membros separados e voltado para +Z. O perfil do samurai compensa sua orientação específica. A seleção automática desse perfil usa dimensões e número de vértices. Confira a seleção em modelos diferentes.
- O modelo deve ser autocontido, com pelo menos 50 vértices. Há suporte a Meshopt. Draco, KTX2 e instâncias não são suportados pelo gerador. Arquivos com animações conservam os clipes. Na ausência de clipes, o programa usa a pose visível e substitui os ossos e morph targets na cópia animada.
- Malhas fundidas, acessórios e poses assimétricas podem gerar estiramento e interseções. Não há física independente do tecido, edição individual de pesos ou animação facial. O processamento de modelos grandes pode levar alguns segundos e consumir bastante memória.
- Para inspecionar um arquivo sem animar, desmarque a opção automática antes da importação.

## Testes

Com Python, Pillow, Playwright e Chromium no PATH, rode `python smoke.py` depois do build. Para testar criação e reimportação do esqueleto, use `python smoke.py caminho/modelo.glb` com um humanoide estático. Os modelos de teste particulares não são versionados.

Three.js e Meshopt são incluídos no HTML. Consulte THREE-LICENSE.txt e MESHOPT-LICENSE.txt.

### Edição com personagem incorporado

Use `npm run build -- caminho/Samurai.glb` para gerar também dist/CharacterForge-Samurai.html. O arquivo HTML inclui o modelo escolhido e abre em Caminhada quando esse clipe existe. Se a importação automática estiver desligada, use **Animar agora** embaixo da prévia do modelo estático.

## Edição e captura · 0.3.0

No perfil do samurai, 15 ossos adicionais dão movimento ao cabelo e às pontas do cachecol. O atraso é calculado por fase e não detecta colisões. A marcha e a corrida incluem apoio linear em relação ao deslocamento do chão e recuperação da perna por cinemática inversa. Os clipes ficam no lugar.

- Em **Editar movimento**, pause, escolha um quadro na barra, uma articulação e um eixo local. Ajuste o ângulo, clique em **Aplicar** e confira o ciclo. **Desfazer** mantém até 30 correções durante a sessão. O efeito de uma correção diminui até 14% do ciclo para cada lado. Para manter a edição, baixe o GLB antes de trocar o modelo.
- Em **Transferir animação**, um GLB Forge pode emprestar os movimentos principais. A opção para nomes Mixamo é experimental, usa direções de ossos, presume orientação compatível e não transfere deslocamento global. Confira os resultados em cada combinação de poses e proporções.
- A edição com captura aceita um vídeo curto pelo botão **Capturar de vídeo**. O processamento usa os primeiros 10 segundos a 15 amostras por segundo, uma pessoa inteira de frente e sem oclusões. O reconhecimento estima direções do tronco, braços e pernas. Não reproduz dedos, expressões, objetos, contato dos pés ou trajetória no espaço. Os clipes não recebem fechamento automático do ciclo. Exporte o GLB para guardar o resultado. Os dispositivos com pouca memória podem não suportar a captura.
- Para compilar com captura offline use `npm run build -- caminho/Samurai.glb caminho/pose.task`. Abra dist/Studio.html. O segundo arquivo é o [Pose Landmarker Lite do MediaPipe](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task), SHA-256 59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a. Consulte MEDIAPIPE-LICENSE.txt. O arquivo do personagem e o modelo de detecção ficam fora do Git.
- Use `node verify.mjs caminho/Samurai.glb` com a exportação Forge para verificar continuidade angular e amostrar o apoio em 80 instantes por ciclo. As medidas de apoio são específicas das cadências geradas.

## Folha de sprite 2.5D · 0.4.1

O botão **Preset 2.5D lateral** coloca a câmera de lado, 512 px por quadro e 16 quadros por ciclo. **Baixar folha PNG + JSON** entrega a folha transparente e um JSON com o mesmo nome: clipe, tamanho e retângulo de cada quadro, colunas/linhas, duração, FPS do ciclo, distância por ciclo (`distancePerCycle`, quando o clipe é Forge) e `anchor`, cuja coordenada `y` é a linha do chão dentro de cada quadro (0 = topo, 1 = base) para alinhar o personagem pelo pé no jogo.


## Modo 2D por partes (sem GLB)

Abra **partes2d.html**. Importe uma folha com as partes do personagem separadas (fundo verde ou transparente): cabeça, tronco, braços, antebraços, mãos, coxas, canelas, botas, arma. O recorte remove o verde, nomeia as partes (lista editável) e monta a marionete com juntas e pivôs ajustáveis por toque. Animações embutidas: parado, andar, correr, pular, golpe de espada e golpe de giro, com balanço de cachecol e cabelo. **Baixar folha PNG + JSON** exporta a animação escolhida em 16 quadros de 512 px com âncora do pé, pronta para jogo 2.5D.
