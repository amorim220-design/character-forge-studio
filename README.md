# Character Forge Studio · 0.2.0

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
- O modelo deve ser autocontido, com pelo menos 50 vértices. Há suporte a Meshopt. Draco, KTX2, instâncias e morph targets não são suportados pelo gerador. Modelos que já têm esqueleto ou animações preservam a reprodução original.
- Malhas fundidas, acessórios e poses assimétricas podem gerar estiramento e interseções. Não há física independente do tecido, edição individual de pesos ou animação facial. O processamento de modelos grandes pode levar alguns segundos e consumir bastante memória.
- Para inspecionar um arquivo sem animar, desmarque a opção automática antes da importação.

## Testes

Com Python, Pillow, Playwright e Chromium no PATH, rode `python smoke.py` depois do build. Para testar criação e reimportação do esqueleto, use `python smoke.py caminho/modelo.glb` com um humanoide estático. Os modelos de teste particulares não são versionados.

Three.js e Meshopt são incluídos no HTML. Consulte THREE-LICENSE.txt e MESHOPT-LICENSE.txt.
