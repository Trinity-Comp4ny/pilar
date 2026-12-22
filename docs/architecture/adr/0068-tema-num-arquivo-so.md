# ADR 0068: Concentrar o visual em tema.css, com cantos por papel

**Data:** 2026-12-21
**Status:** Accepted

## Contexto

O dono achou a interface infantil (pílula em tudo, traço e peso fortes) e quer trocar botão, cor e
fonte de forma padronizada, sem caça a arquivo. O canto estava escrito à mão: 90 `<Button>` com
`rounded-full` próprio e dezenas de chips e selos soltos.

- **Biblioteca com tema próprio** (Mantine, Untitled UI): refaz todas as telas e contraria a ADR 0020.
- **Tema salvo no banco**: o visual passa a depender de rede no primeiro desenho; exige migration.
- **Variáveis CSS num arquivo, sobre o shadcn que já usamos**: uma troca propaga para tudo.

## Decisão

- `src/styles/tema.css` é o único lugar de verde, cantos, fonte, pesos e traço. `tokens.css` o importa.
- Canto por papel: `rounded-control` (toca), `rounded-md` (campo), `rounded-lg` (contém), `rounded-tag`
  (informa). `rounded-full` só para o que é círculo ou barra.
- Padrão: 8 px no botão e no campo, 12 px no cartão, 6 px no selo, Geist, peso 500, traço 1,6.
- Portal Ultra > Aparência ajusta no aparelho de quem mexe; vale para todos quando entra em `tema.css`.
- Navegação usa `@tabler/icons-react` (grua, pilha de pranchas); o resto segue Lucide.
- Menu: trilho só com ícones, painel com busca, cartão que a pessoa escolhe e conta. Verde cheio
  marca o módulo, verde suave marca a página.

## Consequências

**Positivas:** troca de visual em uma linha; teste impede canto solto em botão e selo.

**Negativas / riscos:** o cartão do menu guarda a escolha por aparelho; duas famílias de ícone, com o
traço igualado por CSS. A landing entrou no tema no PR seguinte (22/12/2026), com as mesmas variáveis.
