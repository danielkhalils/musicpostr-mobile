# 🌐 Serviços e APIs Externas — Musicpostr Mobile

Este documento descreve a camada de integração de dados localizada em `src/services/`, as APIs de terceiros consumidas, a persistência no Supabase e as políticas de cache e segurança.

---

## 📡 1. Provedores e APIs Consumidas

```mermaid
flowchart LR
    App["Musicpostr Mobile"]

    subgraph Supabase ["Supabase (Backend Oficial)"]
        SB_DB["PostgreSQL + RLS<br/>Reviews, Comunidades, Listas, Amigos"]
        SB_AUTH["Supabase Auth<br/>Email/Senha + Google OAuth PKCE"]
    end

    subgraph Genius ["Genius API"]
        GN["api.genius.com / genius.com/api<br/>Créditos de Produção, Produtores & Fotos"]
    end

    subgraph MB ["MusicBrainz + Cover Art Archive"]
        MB1["musicbrainz.org/ws/2<br/>Catálogo, Discografia, Relações"]
        CAA["coverartarchive.org<br/>Capas Frente / Verso HD"]
    end

    subgraph Streaming ["Deezer & Apple Music / iTunes"]
        DZ["api.deezer.com<br/>Fotos Oficiais, Álbuns, Busca"]
        IT["itunes.apple.com / rss.marketingtools.apple.com<br/>Rankings Globais & Brasil, Lançamentos"]
    end

    subgraph Wiki ["Wikipedia & Wikidata"]
        WK["wikipedia.org / wikidata.org<br/>Premiações Oficiais, Biografias, Gravadoras"]
    end

    App --> SB_DB
    App --> SB_AUTH
    App --> GN
    App --> MB1
    App --> CAA
    App --> DZ
    App --> IT
    App --> WK
```

---

## 🗄️ 2. Camada Supabase (`supabase.ts`, `auth.service.ts`, `catalog.service.ts`, `profile.service.ts`, `community.service.ts`, `notifications.service.ts`, `settings.service.ts`)

- **Autenticação (`auth.service.ts`)**:
  - Login/cadastro com e-mail e senha, recuperação de senha (`forgot-password.tsx`) e OAuth Google via `expo-web-browser` + callback dedicado (`src/app/auth/callback.tsx`).
  - Redirecionamento automático para `/login` quando não autenticado ou após desconectar.
- **Catálogo & Social (`catalog.service.ts`, `profile.service.ts`)**:
  - Avaliações de álbuns (1–10 com faixa favorita), curtidas, comentários com respostas aninhadas, edição, exclusão e menções `@usuario`.
  - Amizades (solicitar, aceitar, recusar, remover), bloqueio, silenciamento e denúncias sincronizados com Configurações (`Contas Bloqueadas` / `Contas Silenciadas`).
  - Listas personalizadas (`user_lists` / `user_list_items`), favoritos, álbuns ouvidos, artistas seguidos e status **Superfã**.
- **Comunidades de Álbuns (`community.service.ts`)**:
  - Tabelas `album_communities`, `album_community_members` e `album_community_comments` com RLS.
  - Cada álbum possui uma única comunidade criada sob demanda quando um usuário inicia a primeira discussão.
- **Segurança no Banco (PostgreSQL / Supabase)**:
  - Views públicas (`v_popular_albums`, `v_top_rated_albums`, `v_profile_stats`) configuradas com `security_invoker = true` para respeitar as políticas RLS do usuário consultante.
  - Funções de trigger (`handle_updated_at`, `sync_user_list_items_count`, `sync_profile_avatar_to_content`, `handle_new_auth_user`, `handle_new_user`) com `search_path = public` travado e `EXECUTE` revogado de `anon`/`authenticated` via RPC.

---

## 🎛️ 3. Produção e Créditos (`genius.service.ts` + `credits.service.ts`)

- **`genius.service.ts`**:
  - Integração híbrida com a API do **Genius**: usa a API oficial autenticada (`https://api.genius.com` com `Bearer`) quando `EXPO_PUBLIC_GENIUS_ACCESS_TOKEN` está configurado no `.env`, com fallback automático para `https://genius.com/api`.
  - `fetchGeniusAlbumCredits`: busca apenas os créditos gerais do álbum (`/search/multi` + `/albums/{id}`) de forma leve, sem pré-carregar faixas individuais.
  - `fetchGeniusTrackCredits`: carregado **sob demanda** somente quando o usuário toca no ícone de informação (`Info`) de uma faixa na tela do álbum, retornando produtores, compositores, engenheiros, mixagem, masterização, músicos e fotos oficiais.
  - `fetchGeniusProducerDiscography`: busca paginada (**10 em 10**) do perfil do produtor/creditado (foto oficial, bio e todos os álbuns em que trabalhou — próprios ou para outros artistas).
- **`credits.service.ts`**:
  - Unifica **Genius + MusicBrainz** em paralelo para `fetchAlbumCreditsFromApi`, `fetchTrackCreditsOnDemand` e `fetchPersonProducedAlbums` (paginado 10 em 10).
  - Resolve fotos oficiais reais de produtores/compositores em cascata: **Genius → Deezer → Wikipedia** (filtrando placeholders `default_avatar`).

---

## 🏆 4. Premiações e Indicações (`awards.service.ts`)

- Combina **Supabase + Wikipedia (EN/PT/ES) + Wikidata (P166/P1411/P800)**.
- **Sincronização estrita Artista × Álbum**:
  - Tela do Artista (`getArtistAwardsFromSupabase` / `fetchAllArtistAwardsFromApi`) exibe **todas** as premiações e indicações da carreira inteira (independente da obra), deduplicando idiomas via `mergeLanguageWikiAwards` e chave canônica `getCanonicalAwardKey`.
  - Tela do Álbum (`getAlbumAwardsFromSupabase` / `fetchAlbumAwardsFromApi`) filtra **estritamente** apenas as premiações/indicações vinculadas àquele álbum específico, sem vazar singles ou prêmios de carreira.

---

## 💿 5. Discografia, Buscas, Rankings e Textos (`musicBrainz.service.ts`, `discographyValidator.service.ts`, `artistImage.service.ts`, `coverArt.service.ts`, `recordLabel.service.ts`, `src/utils/text.ts`)

- **`discographyValidator.service.ts`**: valida e separa estritamente **Álbuns Oficiais** de **Singles e EPs** usando múltiplas fontes (MusicBrainz + iTunes `trackCount`/sufixos + Deezer + heurísticas locais).
- **Rankings (`musicBrainz.service.ts`)**: consulta Apple Music / iTunes RSS e Search com escopo **Internacional** e **Local (Brasil)**, cache TTL de 5 minutos, capas otimizadas (`200x200bb-80` / `400x400bb-80`) e filtro regional (ocultando K-Pop no escopo Brasil).
- **Resolução de Álbuns (`fetchAlbumDetailsFromMusicBrainz`)**: suporta MBIDs UUID, `it-album-*` (iTunes), `dz-album-*` (Deezer) e `search-album-*` (resolução automática por artista + título para álbuns produzidos vindos do Genius).
- **Preservação de Caracteres Especiais (`src/utils/text.ts`)**: `decodeDisplayText` decodifica entidades HTML e `safeSemanticKey` preserva nomes compostos por símbolos especiais (`+`, `×`, `÷`, `=`, `-`, `?`, `!`, `&`, `/`) ou alfabetos não-latinos em todas as buscas e deduplicações.
