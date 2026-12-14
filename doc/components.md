# 🧩 Componentes de Interface — Musicpostr Mobile

Catálogo dos componentes reutilizáveis em `src/components/` e provedores globais em `src/context/`.

---

## 📦 Principais Componentes

| Componente | Arquivo | Responsabilidade |
| :--- | :--- | :--- |
| **`FeedPostCard`** | `src/components/FeedPostCard.tsx` | Card padronizado e memoizado (`React.memo`) para atividades e avaliações na Home, Perfil, Comunidades e Minhas Reviews (modos expandido e compacto, badge de faixa favorita, citação em aspas). |
| **`FeedPostModals`** | `src/components/FeedPostModals.tsx` | Modais de comentários (com respostas em thread, edição, exclusão e menções `@`) e compartilhamento associadas aos cards do feed. |
| **`ShareableReviewCard`** | `src/components/ShareableReviewCardView.tsx` | Gerador de cards de compartilhamento (Story e Publicação) com fundo desfocado, citação centralizada em itálico, salvamento direto na galeria e toast com miniatura da capa. |
| **`SmoothModal`** | `src/components/SmoothModal.tsx` | Modal padronizada com fade suave (`variant="sheet"` e `variant="dialog"`) usada em comentários, opções, créditos de faixa e configurações. |
| **`CoverImage`** | `src/components/CoverImage.tsx` | Renderizador otimizado com `expo-image` (`cachePolicy="memory-disk"`), controle de qualidade (`low`/`medium`/`high`) e fallback automático de capas/fotos via Deezer e Cover Art Archive. |
| **`CreditPersonAvatar`** | `src/components/CreditPersonAvatar.tsx` | Avatar circular para produtores, escritores e engenheiros com foto oficial (Genius → Deezer → Wikipedia) e fallback elegante de iniciais. |
| **`StreamingIcon`** | `src/components/StreamingIcon.tsx` | Logos SVG oficiais para **Spotify, Apple Music, YouTube Music, Deezer, Amazon Music, Tidal e SoundCloud**. |
| **`AwardLogo`** | `src/components/AwardLogo.tsx` | Emblemas oficiais de premiações musicais (Grammy, Latin Grammy, VMA, BRIT, Billboard, Multishow, etc.). |
| **`FavoriteTrackBadge`** | `src/components/FavoriteTrackBadge.tsx` | Selo padronizado que exibe a faixa favoritada pelo usuário no card da avaliação. |
| **`MobileHeader`** / **`PageHeader`** | `src/components/MobileHeader.tsx`, `PageHeader.tsx` | Cabeçalhos consistentes com SafeArea, navegação de retorno e acesso a notificações. |
| **`RecordLabelLogo`** | `src/components/RecordLabelLogo.tsx` | Logotipo oficial de gravadoras. |
| **`SuperfanCelebration`** | `src/components/SuperfanCelebration.tsx` | Animação celebratória ao ativar o modo Superfã em um artista. |

---

## 🔔 Sistema de Toast Global (`src/context/ToastContext.tsx`)

- **`ToastProvider` / `useToast()` / `showDynamicToast()`**:
  - Exibe notificações animadas estilo **Dynamic Island** no topo da tela para todas as ações de salvar, editar, excluir, favoritar, seguir, comentar, gerenciar listas/amigos/comunidades (exceto telas de Configurações, que possuem banner inline próprio).
  - Suporta **`imageUri?: string`** para exibir a **miniatura da capa do álbum** (`36×36` com selo de confirmação) ao publicar/atualizar avaliações ou interagir com álbuns.
