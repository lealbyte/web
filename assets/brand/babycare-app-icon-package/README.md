# BabyCare — pacote de ícones do aplicativo

## Identidade
Ícone baseado na arte aprovada: bebê acolhido pelo coração, traço pink e detalhes em lilás, turquesa, amarelo e coral. Sem texto.

## Arquivos
- `master/babycare-icon-1024.png`: PNG 1024×1024 com cantos transparentes.
- `master/babycare-icon-1024-fullbleed.png`: PNG quadrado sem transparência, para lojas/serviços que aplicam máscara.
- `ios/AppIcon.appiconset/`: tamanhos auxiliares e `Contents.json` para Xcode. O conjunto universal usa o arquivo 1024×1024.
- `android/`: tamanhos launcher por densidade, versão Play Store e foreground adaptativo.
- `web/`: favicon/PWA e Apple Touch Icon.
- `expo/app-config-snippet.json`: exemplo de configuração para Expo.

## Como aplicar no workspace Antigravity
1. Copie `master/babycare-icon-1024.png` para `public/brand/` ou `assets/brand/` do projeto.
2. Se o projeto usar Expo, adapte o snippet de `expo/` ao `app.json`/`app.config.ts` existente; não sobrescreva configurações sem revisar.
3. Para Android nativo, copie os PNGs das pastas `mipmap-*` para os diretórios correspondentes em `android/app/src/main/res/`.
4. Para iOS nativo, copie `AppIcon.appiconset` para o catálogo de assets do target.
5. Para PWA/web, configure `web/` como ícones do manifest e favicon.
6. Atualize também a Splash Screen para usar a mesma identidade, mas não estique o ícone; centralize-o sobre fundo `#FFFDFC`.
7. Antes de build/release, valide máscaras, safe areas, legibilidade em tamanhos pequenos e prévias em Android/iOS.

## Importante
- Os arquivos são derivados da imagem aprovada e redimensionados; não são uma reconstrução vetorial.
- O formato e os tamanhos finais devem ser conferidos com a stack e as exigências atuais das lojas.
- Não substitua o logo completo usado nas telas internas sem verificar a diretriz de marca.
