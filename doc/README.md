# 📚 Documentação Técnica — Musicpostr Mobile

Bem-vindo à documentação técnica oficial do **Musicpostr Mobile**, aplicativo multiplataforma desenvolvido com **React Native**, **Expo SDK 58**, **Expo Router** e **Supabase**.

Aqui você encontra a especificação completa da arquitetura, fluxo de dados, telas, componentes de interface, integrações com APIs musicais, segurança, persistência e guia de execução.

---

## 🗺️ Mapa da Documentação

| Documento | Descrição |
| :--- | :--- |
| [🚀 Guia de Início Rápido](getting-started.md) | Pré-requisitos, variáveis de ambiente (`.env`), instalação de dependências e execução em Android, iOS e Web. |
| [🏛️ Arquitetura do Sistema](architecture.md) | Estrutura de pastas, fluxo de dados, Expo Router, Context Providers (`Auth`, `Theme`, `Settings`, `Toast`), Event Bus e segurança. |
| [📱 Telas e Rotas](routes-and-screens.md) | Detalhamento de todas as abas (`(tabs)`), rotas dinâmicas (`album/[id]`, `artist/[id]`, `community/[albumId]`, `album-reviews/[id]`, `label/[id]`, `list/[id]`, `user/[username]`) e telas auxiliares. |
| [🧩 Componentes de Interface](components.md) | Catálogo de componentes reutilizáveis (`FeedPostCard`, `SmoothModal`, `ShareableReviewCard`, `CoverImage`, `CreditPersonAvatar`, `StreamingIcon`, `AwardLogo`, `ToastContext`). |
| [🌐 Serviços e APIs Externas](services-and-apis.md) | Integração com Supabase, Genius API, MusicBrainz, Deezer, Apple Music/iTunes, Wikipedia/Wikidata e Cover Art Archive. |
| [💾 Persistência, Cache e Eventos](storage-and-events.md) | Camada híbrida Supabase + armazenamento local (`Storage`), TTLs de cache e mensageria interna (`AppEvents`). |
| [🎨 Design System e Temas](styling-and-theming.md) | NativeWind (Tailwind CSS), paletas Dark e Light, tokens de cor, tipografia, modais suaves e tratamento de SafeArea. |
| [📦 Compilação e Deploy](build-and-deployment.md) | Configurações do EAS Build (`eas.json`), compilação nativa em nuvem (AAB/APK para Android, IPA para iOS) e publicação. |

---

## ⚡ Visão Geral Rápida do Projeto

- **Framework**: [React Native 0.88.2](https://reactnative.dev/)
- **Core UI**: [React 19.3.0](https://react.dev/)
- **Ecossistema**: [Expo SDK 58 (~58.1.2)](https://docs.expo.dev/)
- **Roteamento**: [Expo Router (~58.0.x)](https://docs.expo.dev/router/introduction/)
- **Backend & Auth**: [Supabase](https://supabase.com/) (PostgreSQL + RLS + Auth Email/Google OAuth PKCE + Storage)
- **APIs Musicais**: Genius API, MusicBrainz, Deezer API, Apple Music / iTunes RSS & Search, Cover Art Archive, Wikipedia / Wikidata
- **Estilização**: [NativeWind v4](https://www.nativewind.dev/) + [Tailwind CSS](https://tailwindcss.com/)
- **Ícones**: [Lucide React Native](https://lucide.dev/) + SVGs nativos (`react-native-svg`)
- **Imagens**: [Expo Image](https://docs.expo.dev/versions/latest/sdk/image/) com cache `memory-disk`
