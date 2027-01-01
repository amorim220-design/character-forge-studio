# Character Forge Studio · 0.1.1

Prévia de personagens 3D e criação de sprites 2.5D no navegador. Interface em português. Funciona localmente com WebGL 2.

## Teste rápido

Abra CharacterForge.html no Chrome ou Edge. Se estiver usando o código-fonte, rode `npm ci` e `npm run build` com Node.js 22 e abra o arquivo em dist.

1. Escolha Marcha e Lateral para ver o Sentinela de perfil.
2. Ajuste o zoom observando o ciclo inteiro. A borda quadrada indica o recorte.
3. Escolha 256 px e 16 quadros. Baixe a folha PNG de 1024 × 1024 com quatro colunas e quatro linhas. Leia da esquerda para a direita, de cima para baixo. A grade de chão fica fora da imagem exportada.
4. Para usar seu próprio modelo, importe um GLB com recursos incorporados, sem Draco ou KTX2. A compressão Meshopt é aceita offline. Se a vista frontal mostrar as costas, use **Girar modelo 180°** antes de exportar. O seletor lista as animações do arquivo. Modelos sem clipes ficam em pose estática.

A folha amostra um ciclo sem repetir o quadro final. Movimentos que deslocam o personagem podem sair do recorte. Reduza o zoom se necessário. A versão atual não salva a sessão, não cria modelos a partir de fotos e não gera esqueletos. A demonstração é uma animação procedural simples.

## Desenvolvimento

Após o build, execute `python smoke.py` com Pillow, Playwright e Chromium no PATH. O teste usa um GLB sintético e verifica dimensões, transparência, margens e movimento do robô.

Próximos experimentos sugeridos: salvar configurações de câmera, controlar o deslocamento dos clipes e validar com um personagem humano animado do KAGE.

A renderização usa Three.js. O decodificador Meshopt está incluído. Consulte THREE-LICENSE.txt e MESHOPT-LICENSE.txt. O código do Nobody não foi incorporado.
