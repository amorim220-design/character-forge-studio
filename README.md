# Character Forge Studio · 0.3.0

Transforme um GLB humanoide estático em um personagem com esqueleto, sete movimentos e sprites transparentes. O processamento ocorre no navegador com WebGL 2. O arquivo original permanece intacto.

## Como usar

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

Use `npm run build -- caminho/Samurai-Animado.glb` para gerar também dist/CharacterForge-Samurai.html. O arquivo HTML inclui o modelo escolhido e abre em Caminhada quando esse clipe existe. Se a importação automática estiver desligada, use **Animar agora** embaixo da prévia do modelo estático.

## Edição e captura · 0.3.0

No perfil do samurai, 15 ossos adicionais dão movimento ao cabelo e às pontas do cachecol. O atraso é calculado por fase e não detecta colisões. A marcha e a corrida incluem apoio linear em relação ao deslocamento do chão e recuperação da perna por cinemática inversa. Os clipes ficam no lugar.

- Em **Editar movimento**, pause, escolha um quadro na barra, uma articulação e um eixo local. Ajuste o ângulo, clique em **Aplicar** e confira o ciclo. **Desfazer** mantém até 30 correções durante a sessão. O efeito de uma correção diminui até 14% do ciclo para cada lado. Para manter a edição, baixe o GLB antes de trocar o modelo.
- Em **Transferir animação**, um GLB Forge pode emprestar os movimentos principais. A opção para nomes Mixamo é experimental, usa direções de ossos, presume orientação compatível e não transfere deslocamento global. Confira os resultados em cada combinação de poses e proporções.
- A edição com captura aceita um vídeo curto pelo botão **Capturar de vídeo**. O processamento usa os primeiros 10 segundos a 15 amostras por segundo, uma pessoa inteira de frente e sem oclusões. O reconhecimento estima direções do tronco, braços e pernas. Não reproduz dedos, expressões, objetos, contato dos pés ou trajetória no espaço. Os clipes não recebem fechamento automático do ciclo. Exporte o GLB para guardar o resultado. Os dispositivos com pouca memória podem não suportar a captura.
- Para compilar com captura offline use `npm run build -- caminho/Samurai-Animado.glb caminho/pose.task`. Abra dist/Studio.html. O segundo arquivo é o [Pose Landmarker Lite do MediaPipe](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task), SHA-256 59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a. Consulte MEDIAPIPE-LICENSE.txt. O arquivo do personagem e o modelo de detecção ficam fora do Git.
- Use `node verify.mjs caminho/Samurai-Animado.glb` com a exportação Forge para verificar continuidade angular e amostrar o apoio em 80 instantes por ciclo. As medidas de apoio são específicas das cadências geradas.
