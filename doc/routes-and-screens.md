# 📱 Telas e Rotas — Musicpostr Mobile

O aplicativo utiliza roteamento baseado em arquivos com **Expo Router**, localizado em `src/app/`.

---

## 🗂️ Mapa de Rotas

```mermaid
flowchart TD
    Root["src/app/_layout.tsx (Root Stack + Providers)"]

    subgraph Tabs ["(tabs)/_layout.tsx (Floating Bottom Tabs)"]
        TabHome["(tabs)/index.tsx (Início — Feed de Amigos)"]
        TabReviews["(tabs)/reviews.tsx (Comunidades)"]
        TabRankings["(tabs)/rankings.tsx (Rankings)"]
        TabArtists["(tabs)/artists.tsx (Buscar)"]
        TabProfile["(tabs)/profile.tsx (Perfil)"]
    end

    subgraph Dynamic ["Rotas Dinâmicas"]
        AlbumDetail["album/[id].tsx (Detalhes do Álbum)"]
        AlbumReviews["album-reviews/[id].tsx (Avaliações de Amigos)"]
        ArtistDetail["artist/[id].tsx (Artista / Produtor)"]
        CommunityDetail["community/[albumId].tsx (Comunidade do Álbum)"]
        LabelDetail["label/[id].tsx (Gravadora)"]
        ListDetail["list/[id].tsx (Detalhes da Lista)"]
        UserDetail["user/[username].tsx (Perfil de Usuário)"]
    end

    subgraph Stacks ["Telas Auxiliares e Auth"]
        Favorites["favorites.tsx"]
        Friends["friends.tsx"]
        Idols["idols.tsx"]
        Lists["lists.tsx"]
        MyReviews["my-reviews.tsx"]
        Notifications["notifications.tsx"]
        Settings["settings.tsx"]
        TopAlbuns["top-albuns.tsx"]
        Login["login.tsx"]
        Register["register.tsx"]
        ForgotPassword["forgot-password.tsx"]
        AuthCallback["auth/callback.tsx"]
    end

    Root --> Tabs
    Root --> Dynamic
    Root --> Stacks
```

---

## 📑 Detalhamento das Telas

### 1. Abas Principais (`src/app/(tabs)/`)

- **Início (`index.tsx`)**:
  - Timeline virtualizada (`FlatList`) exibindo exclusivamente atividades e avaliações de **amigos** (com suporte a modo expandido/compacto, curtidas, comentários com respostas, edição, exclusão e menções `@`).
- **Comunidades (`reviews.tsx`)**:
  - Seção **Comunidades dos álbuns** em formato circular com o nome completo do álbum abaixo.
  - Busca ao vivo de álbuns com opção *"Ver comunidade"* ou *"Iniciar discussão na comunidade"* (criando a comunidade sob demanda).
  - Feed comunitário virtualizado com filtros e paginação.
- **Rankings (`rankings.tsx`)**:
  - Abas **Mais bem avaliados** (paginação 10 em 10), **Populares** e **Novos lançamentos**.
  - Filtro discreto entre **Internacionais** (padrão) e **Locais (Brasil)**.
  - Pódio Top 3 com troféus Ouro, Prata e Bronze + listagem a partir da 4ª posição sem repetição, e filtros de *Momentos e Gêneros*.
- **Buscar (`artists.tsx`)**:
  - Busca unificada por artistas oficiais publicados (sem duplicatas), álbuns, EPs, músicas, gravadoras, gêneros e usuários (usando `@`).
- **Perfil (`profile.tsx`)**:
  - Estatísticas sincronizadas em tempo real: Avaliações, Média, Listas, Amigos, **Comunidades** e Favoritos.
  - Abas **Avaliados**, **Favoritados** e **Comunidades** (atividades de comentários/respostas em comunidades).
  - Em perfis de outros usuários (`user/[username].tsx`), ações sociais completas: adicionar/aceitar/remover amigo, silenciar, bloquear e denunciar.

### 2. Rotas Dinâmicas

- **Detalhes do Álbum (`album/[id].tsx`)**:
  - Capa em destaque (frente/verso via Cover Art Archive), título completo sem truncamento e badges de **Formato, Lançamento, Gênero, Duração e Ouvintes**.
  - Notas em swipe: **Nota da Comunidade** em primeiro e **Nota dos Amigos** em segundo.
  - Seção **"Ouvir no Streaming"** em carrossel horizontal deslizante com logos oficiais grandes (`34px`) e quebra de linha natural para **Spotify, Apple Music, YouTube Music, Deezer, Amazon Music, Tidal e SoundCloud**.
  - **Músicas do Álbum**: lista limpa com ícone de informação (`Info`) que carrega sob demanda (Genius + MusicBrainz) os produtores e créditos da faixa na modal inferior alinhada à base da tela.
  - **Produção e Créditos**: ficha técnica com foto oficial; tocar em qualquer produtor abre o perfil dele com foto e todos os álbuns produzidos.
  - **Indicações e Premiações**: somente prêmios/indicações deste álbum específico, sincronizados com a tela do artista.
  - **Avaliações de Amigos** + link para `album-reviews/[id].tsx`, e acesso à **Comunidade do álbum** no menu de três pontos.
  - Publicar/editar avaliação dispara o toast estilo Dynamic Island com a **miniatura da capa do álbum**.
- **Detalhes do Artista / Produtor (`artist/[id].tsx`)**:
  - Banner com foto oficial em alta resolução, badge de tipo (`Artista`, `Banda` ou papel de produção como `Produtor`), botões **Seguir** e **Superfã**.
  - **Álbuns Oficiais** estritamente separados de **Singles e EPs** (com validação multi-fonte).
  - **Trabalhos em Produção e Créditos**: lista paginada (**10 em 10**) de todos os álbuns em que o produtor/creditado trabalhou (próprios ou para outros artistas), com filtros (*Todos*, *Para outros artistas*, *Obras próprias*) e navegação direta para cada álbum.
  - **Indicações e Premiações**: todas as premiações e indicações da carreira inteira.
- **Comunidade do Álbum (`community/[albumId].tsx`)**:
  - Hero compacto com capa desfocada, card de **Nota da Comunidade**, botão **Tornar-se Membro** e discussões em threads com respostas, edição e exclusão.
- **Avaliações de Amigos do Álbum (`album-reviews/[id].tsx`)**:
  - Tela dedicada com todas as avaliações de amigos para um álbum específico.
- **Gravadora (`label/[id].tsx`)**, **Lista (`list/[id].tsx`)** e **Perfil de Usuário (`user/[username].tsx`)**.

### 3. Telas Auxiliares e Autenticação

- `favorites.tsx`, `friends.tsx` (com contagem real de avaliações e menu de opções), `idols.tsx`, `lists.tsx`, `my-reviews.tsx`, `notifications.tsx`, `top-albuns.tsx`, `settings.tsx` (incluindo Contas Bloqueadas, Contas Silenciadas, Trocar de Conta e tema), `login.tsx`, `register.tsx`, `forgot-password.tsx` e `auth/callback.tsx`.
