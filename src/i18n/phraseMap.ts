import type { AppLanguageOption } from "@/services/settings.service";

interface Pair {
  en: string;
  es: string;
}

/**
 * Mapa completo e sincronizado de todas as strings de interface (botões, banners,
 * cabeçalhos, placeholders, modais, alertas, rótulos e mensagens) do Musicpostr
 * em Português -> Inglês (en-US) e Espanhol (es-ES).
 */
const PHRASE_MAP: Record<string, Pair> = {
  // === Comuns / Navegação / Botões ===
  Voltar: { en: "Back", es: "Volver" },
  "Voltar ao Perfil": { en: "Back to Profile", es: "Volver al Perfil" },
  "Voltar ao Álbum": { en: "Back to Album", es: "Volver al Álbum" },
  "Voltar para Listas": { en: "Back to Lists", es: "Volver a Listas" },
  "Voltar para o Login": {
    en: "Back to Login",
    es: "Volver al Inicio de Sesión",
  },
  "Todas as Configurações": { en: "All Settings", es: "Toda la Configuración" },
  Configurações: { en: "Settings", es: "Configuración" },
  Notificações: { en: "Notifications", es: "Notificaciones" },
  Cancelar: { en: "Cancel", es: "Cancelar" },
  Excluir: { en: "Delete", es: "Eliminar" },
  Remover: { en: "Remove", es: "Quitar" },
  Editar: { en: "Edit", es: "Editar" },
  Fechar: { en: "Close", es: "Cerrar" },
  "Fechar modal": { en: "Close modal", es: "Cerrar modal" },
  "Fechar comentários": { en: "Close comments", es: "Cerrar comentarios" },
  "Fechar boas-vindas": { en: "Dismiss welcome", es: "Cerrar bienvenida" },
  Limpar: { en: "Clear", es: "Limpiar" },
  Salvar: { en: "Save", es: "Guardar" },
  "Salvar Alterações": { en: "Save Changes", es: "Guardar Cambios" },
  "Salvar edição": { en: "Save edit", es: "Guardar edición" },
  "Salvar Lista": { en: "Save List", es: "Guardar Lista" },
  Adicionar: { en: "Add", es: "Añadir" },
  Responder: { en: "Reply", es: "Responder" },
  Compartilhar: { en: "Share", es: "Compartir" },
  "Compartilhar Perfil": { en: "Share Profile", es: "Compartir Perfil" },
  "Compartilhar perfil": { en: "Share profile", es: "Compartir perfil" },
  "Compartilhar publicação": { en: "Share post", es: "Compartir publicación" },
  "Compartilhar Nota": { en: "Share Rating", es: "Compartir Nota" },
  "Compartilhar nota": { en: "Share rating", es: "Compartir nota" },
  "Compartilhar Álbum": { en: "Share Album", es: "Compartir Álbum" },
  "Compartilhar Atividade": { en: "Share Activity", es: "Compartir Actividad" },
  "Compartilhar Card": { en: "Share Card", es: "Compartir Tarjeta" },
  "Compartilhar card do Musicpostr": {
    en: "Share Musicpostr card",
    es: "Compartir tarjeta de Musicpostr",
  },
  "Compartilhar nos Stories": {
    en: "Share to Stories",
    es: "Compartir en Stories",
  },
  Erro: { en: "Error", es: "Error" },
  Agora: { en: "Now", es: "Ahora" },
  agora: { en: "now", es: "ahora" },
  "Agora mesmo": { en: "Just now", es: "Ahora mismo" },
  Recente: { en: "Recent", es: "Reciente" },
  Você: { en: "You", es: "Tú" },
  Usuário: { en: "User", es: "Usuario" },
  Visitante: { en: "Guest", es: "Invitado" },
  Artista: { en: "Artist", es: "Artista" },
  Álbum: { en: "Album", es: "Álbum" },
  Álbuns: { en: "Albums", es: "Álbumes" },
  Música: { en: "Music", es: "Música" },
  Lista: { en: "List", es: "Lista" },
  Oficial: { en: "Official", es: "Oficial" },
  Independente: { en: "Independent", es: "Independiente" },
  Padrão: { en: "Default", es: "Estándar" },
  Geral: { en: "General", es: "General" },
  Todos: { en: "All", es: "Todos" },
  "Ver mais": { en: "See more", es: "Ver más" },
  "Ver menos": { en: "See less", es: "Ver menos" },
  Recolher: { en: "Collapse", es: "Contraer" },
  "Ver Perfil": { en: "View Profile", es: "Ver Perfil" },
  "Ver perfil": { en: "View profile", es: "Ver perfil" },
  "Ver álbum": { en: "View album", es: "Ver álbum" },
  "Ver álbum →": { en: "View album →", es: "Ver álbum →" },
  "Ver EP →": { en: "View EP →", es: "Ver EP →" },
  "Ouvir →": { en: "Listen →", es: "Escuchar →" },
  Seguir: { en: "Follow", es: "Seguir" },
  Seguindo: { en: "Following", es: "Siguiendo" },
  Superfã: { en: "Superfan", es: "Superfan" },
  "SUPERFÃ!": { en: "SUPERFAN!", es: "¡SUPERFAN!" },
  "Novo Ídolo": { en: "New Idol", es: "Nuevo Ídolo" },
  Ídolo: { en: "Idol", es: "Ídolo" },
  Ídolos: { en: "Idols", es: "Ídolos" },
  Amigos: { en: "Friends", es: "Amigos" },
  Comunidades: { en: "Communities", es: "Comunidades" },
  Avaliações: { en: "Reviews", es: "Reseñas" },
  Avaliação: { en: "Review", es: "Reseña" },
  Favorito: { en: "Favorite", es: "Favorito" },
  Favoritar: { en: "Favorite", es: "Favorito" },
  Favoritado: { en: "Favorited", es: "En Favoritos" },
  NOTA: { en: "RATING", es: "NOTA" },
  ÁLBUM: { en: "ALBUM", es: "ÁLBUM" },
  Entrar: { en: "Sign In", es: "Entrar" },
  Cadastrar: { en: "Sign Up", es: "Registrarse" },
  Bloquear: { en: "Block", es: "Bloquear" },
  Desativar: { en: "Deactivate", es: "Desactivar" },
  Gravadora: { en: "Record Label", es: "Discográfica" },
  "Mais opções": { en: "More options", es: "Más opciones" },
  "Mais opções do perfil": {
    en: "More profile options",
    es: "Más opciones del perfil",
  },
  Vencedor: { en: "Winner", es: "Ganador" },
  Indicado: { en: "Nominee", es: "Nominado" },
  "aval.": { en: "rev.", es: "res." },
  min: { en: "min", es: "min" },
  "• editado": { en: "• edited", es: "• editado" },
  "• Brasil": { en: "• Brazil", es: "• Brasil" },
  "• Sessão atual ativa agora": {
    en: "• Current session active now",
    es: "• Sesión actual activa ahora",
  },
  "• Alerta enviado por e-mail": {
    en: "• Alert sent by email",
    es: "• Alerta enviada por correo",
  },
  comentário: { en: "comment", es: "comentario" },
  comentários: { en: "comments", es: "comentarios" },
  avaliação: { en: "review", es: "reseña" },
  avaliações: { en: "reviews", es: "reseñas" },
  álbum: { en: "album", es: "álbum" },
  álbuns: { en: "albums", es: "álbumes" },
  "álbum salvo": { en: "saved album", es: "álbum guardado" },
  "álbuns salvos": { en: "saved albums", es: "álbumes guardados" },
  "1 álbum": { en: "1 album", es: "1 álbum" },
  "1 avaliação publicada": {
    en: "1 published review",
    es: "1 reseña publicada",
  },
  "Curtir publicação": { en: "Like post", es: "Dar me gusta" },
  "Visualização completa": { en: "Full view", es: "Vista completa" },
  Completo: { en: "Full", es: "Completo" },
  "Visualização compacta": { en: "Compact view", es: "Vista compacta" },
  Compacto: { en: "Compact", es: "Compacto" },
  "Concluindo login...": {
    en: "Completing sign in...",
    es: "Completando inicio de sesión...",
  },

  // === Home / Feed ===
  "Avaliar meu primeiro álbum": {
    en: "Rate my first album",
    es: "Calificar mi primer álbum",
  },
  "Explorar Comunidades": {
    en: "Explore Communities",
    es: "Explorar Comunidades",
  },
  "Erro ao excluir comentário": {
    en: "Failed to delete comment",
    es: "Error al eliminar comentario",
  },
  "Não foi possível excluir este comentário. Tente novamente.": {
    en: "Could not delete this comment. Please try again.",
    es: "No se pudo eliminar este comentario. Inténtalo de nuevo.",
  },
  "Tem certeza que deseja excluir este comentário?": {
    en: "Are you sure you want to delete this comment?",
    es: "¿Seguro que deseas eliminar este comentario?",
  },
  "Excluir comentário": { en: "Delete comment", es: "Eliminar comentario" },
  "Editar comentário": { en: "Edit comment", es: "Editar comentario" },
  "Editando seu comentário": {
    en: "Editing your comment",
    es: "Editando tu comentario",
  },
  "Editando comentário": { en: "Editing comment", es: "Editando comentario" },
  "Edite seu comentário...": {
    en: "Edit your comment...",
    es: "Edita tu comentario...",
  },
  "Adicione um comentário... (use @ para marcar)": {
    en: "Add a comment... (use @ to mention)",
    es: "Añade un comentario... (usa @ para mencionar)",
  },
  "Enviar comentário": { en: "Send comment", es: "Enviar comentario" },
  Comentários: { en: "Comments", es: "Comentarios" },
  "Nenhum comentário ainda": {
    en: "No comments yet",
    es: "Aún no hay comentarios",
  },
  "Seja o primeiro a comentar nesta publicação!": {
    en: "Be the first to comment on this post!",
    es: "¡Sé el primero en comentar esta publicación!",
  },
  "passou a seguir": { en: "started following", es: "empezó a seguir a" },
  "favoritou um álbum": {
    en: "favorited an album",
    es: "marcó un álbum como favorito",
  },
  "avaliou um álbum": { en: "rated an album", es: "calificó un álbum" },

  // === Busca / Artistas ===
  "Pesquisando no catálogo...": {
    en: "Searching catalog...",
    es: "Buscando en el catálogo...",
  },
  "Artista •": { en: "Artist •", es: "Artista •" },
  "Música •": { en: "Track •", es: "Canción •" },
  "Álbum •": { en: "Album •", es: "Álbum •" },
  "EP •": { en: "EP •", es: "EP •" },
  "Musicas em alta": { en: "Trending Tracks", es: "Canciones en tendencia" },
  "EPS em alta": { en: "Trending EPs", es: "EPs en tendencia" },
  "Gênero musical": { en: "Music Genre", es: "Género musical" },
  "Buscar por gravadora": {
    en: "Browse by record label",
    es: "Buscar por discográfica",
  },

  // === Rankings ===
  Populares: { en: "Popular", es: "Populares" },
  "Novos Lançamentos": { en: "New Releases", es: "Nuevos Lanzamientos" },
  Internacionais: { en: "International", es: "Internacionales" },
  "Locais (Brasil)": { en: "Local (Brazil)", es: "Locales (Brasil)" },
  "Top 3 da Busca": { en: "Top 3 Search Results", es: "Top 3 de la Búsqueda" },
  "Top 3 Populares": { en: "Top 3 Popular", es: "Top 3 Populares" },
  "Top 3 Novos Lançamentos": {
    en: "Top 3 New Releases",
    es: "Top 3 Nuevos Lanzamientos",
  },
  "Top 3 Mais Bem Avaliados": {
    en: "Top 3 Top Rated",
    es: "Top 3 Mejor Valorados",
  },
  "Momentos e Gêneros": { en: "Moods & Genres", es: "Momentos y Géneros" },
  "Nenhum álbum encontrado para esse filtro ou busca.": {
    en: "No albums found for this filter or search.",
    es: "No se encontraron álbumes para este filtro o búsqueda.",
  },
  "Buscar por álbum ou artista...": {
    en: "Search by album or artist...",
    es: "Buscar por álbum o artista...",
  },

  // === Comunidades / Reviews ===
  "Todas as reviews": { en: "All reviews", es: "Todas las reseñas" },
  "Últimas postadas": { en: "Latest posted", es: "Últimas publicadas" },
  "Melhores notas": { en: "Highest rated", es: "Mejores notas" },
  "Mais curtidas": { en: "Most liked", es: "Más gustadas" },
  "Álbuns e Comunidades": {
    en: "Albums & Communities",
    es: "Álbumes y Comunidades",
  },
  "Ainda sem comunidade ativa": {
    en: "No active community yet",
    es: "Aún sin comunidad activa",
  },
  "Ver comunidade": { en: "View community", es: "Ver comunidad" },
  "Iniciar discussão na comunidade": {
    en: "Start community discussion",
    es: "Iniciar discusión en la comunidad",
  },
  "Comunidades dos álbuns": {
    en: "Album communities",
    es: "Comunidades de álbumes",
  },
  "Todas as comunidades": {
    en: "All communities",
    es: "Todas las comunidades",
  },
  "Nenhuma comunidade de álbum criada ainda. Busque um álbum acima para iniciar a primeira discussão!":
    {
      en: "No album communities created yet. Search for an album above to start the first discussion!",
      es: "Aún no se ha creado ninguna comunidad. ¡Busca un álbum arriba para iniciar la primera discusión!",
    },
  "Reviews deste álbum": {
    en: "Reviews for this album",
    es: "Reseñas de este álbum",
  },
  "Últimos reviews postados": {
    en: "Latest reviews",
    es: "Últimas reseñas publicadas",
  },
  "Reviews com as maiores notas": {
    en: "Top-rated reviews",
    es: "Reseñas con mejores notas",
  },
  "Reviews mais curtidas": {
    en: "Most liked reviews",
    es: "Reseñas más gustadas",
  },
  "Reviews da Comunidade": {
    en: "Community Reviews",
    es: "Reseñas de la Comunidad",
  },
  "Esta comunidade ainda está vazia. Ela será criada assim que alguém publicar o primeiro comentário sobre este álbum.":
    {
      en: "This community is still empty. It will be created as soon as someone posts the first comment on this album.",
      es: "Esta comunidad aún está vacía. Se creará en cuanto alguien publique el primer comentario sobre este álbum.",
    },
  "Nenhuma review encontrada com os filtros selecionados.": {
    en: "No reviews found matching the selected filters.",
    es: "No se encontraron reseñas con los filtros seleccionados.",
  },
  "Carregar mais avaliações (+10)": {
    en: "Load more reviews (+10)",
    es: "Cargar más reseñas (+10)",
  },
  "COMUNIDADE DO ÁLBUM": { en: "ALBUM COMMUNITY", es: "COMUNIDAD DEL ÁLBUM" },
  "Membro da comunidade": {
    en: "Community member",
    es: "Miembro de la comunidad",
  },
  "Tornar-se membro": { en: "Join community", es: "Unirse a la comunidad" },
  "NOTA DA COMUNIDADE": { en: "COMMUNITY RATING", es: "NOTA DE LA COMUNIDAD" },
  "Este álbum ainda não recebeu avaliações da comunidade": {
    en: "This album has no community reviews yet",
    es: "Este álbum aún no tiene reseñas de la comunidad",
  },
  "Discussão da comunidade": {
    en: "Community discussion",
    es: "Discusión de la comunidad",
  },
  "Compartilhe o que você achou deste álbum e comece a conversa com a comunidade!":
    {
      en: "Share what you thought of this album and start the conversation with the community!",
      es: "¡Comparte qué te pareció este álbum e inicia la conversación con la comunidad!",
    },
  "Esta comunidade ainda não foi iniciada. Envie o primeiro comentário abaixo para criar a comunidade oficial deste álbum!":
    {
      en: "This community has not been started yet. Post the first comment below to create the official community for this album!",
      es: "Esta comunidad aún no ha comenzado. ¡Envía el primer comentario abajo para crear la comunidad oficial de este álbum!",
    },
  "Comente sobre este álbum...": {
    en: "Comment on this album...",
    es: "Comenta sobre este álbum...",
  },
  "Não foi possível excluir o comentário.": {
    en: "Could not delete the comment.",
    es: "No se pudo eliminar el comentario.",
  },
  "Não foi possível editar o comentário.": {
    en: "Could not edit the comment.",
    es: "No se pudo editar el comentario.",
  },
  "Não foi possível enviar seu comentário. Tente novamente.": {
    en: "Could not send your comment. Please try again.",
    es: "No se pudo enviar tu comentario. Inténtalo de nuevo.",
  },

  // === Perfil ===
  "Spam ou conta falsa": {
    en: "Spam or fake account",
    es: "Spam o cuenta falsa",
  },
  "Conteúdo ofensivo ou assédio": {
    en: "Offensive content or harassment",
    es: "Contenido ofensivo o acoso",
  },
  "Discurso de ódio": { en: "Hate speech", es: "Discurso de odio" },
  "Conteúdo inadequado": {
    en: "Inappropriate content",
    es: "Contenido inapropiado",
  },
  "Outro motivo": { en: "Other reason", es: "Otro motivo" },
  "Erro ao excluir": { en: "Delete error", es: "Error al eliminar" },
  "Não foi possível excluir esta avaliação. Tente novamente.": {
    en: "Could not delete this review. Please try again.",
    es: "No se pudo eliminar esta reseña. Inténtalo de nuevo.",
  },
  "Não foi possível adicionar": {
    en: "Could not add",
    es: "No se pudo añadir",
  },
  "Cancelar solicitação": { en: "Cancel request", es: "Cancelar solicitud" },
  "Desfazer amizade": { en: "Remove friend", es: "Eliminar amistad" },
  "Usuário silenciado": { en: "User muted", es: "Usuario silenciado" },
  "Usuário reativado": { en: "User unmuted", es: "Usuario reactivado" },
  "Não foi possível bloquear este usuário.": {
    en: "Could not block this user.",
    es: "No se pudo bloquear a este usuario.",
  },
  "Denúncia enviada": { en: "Report sent", es: "Denuncia enviada" },
  "Obrigado por avisar. Nossa equipe analisará este perfil.": {
    en: "Thank you for letting us know. Our team will review this profile.",
    es: "Gracias por avisar. Nuestro equipo revisará este perfil.",
  },
  "Não foi possível enviar a denúncia. Tente novamente.": {
    en: "Could not submit the report. Please try again.",
    es: "No se pudo enviar la denuncia. Inténtalo de nuevo.",
  },
  "Tem certeza que deseja excluir esta avaliação? Ela também será removida da timeline.":
    {
      en: "Are you sure you want to delete this review? It will also be removed from the timeline.",
      es: "¿Seguro que deseas eliminar esta reseña? También se eliminará de la timeline.",
    },
  "Excluir avaliação": { en: "Delete review", es: "Eliminar reseña" },
  "Excluir Avaliação": { en: "Delete Review", es: "Eliminar Reseña" },
  "Não foi possível atualizar a foto": {
    en: "Could not update photo",
    es: "No se pudo actualizar la foto",
  },
  "Tente novamente em instantes.": {
    en: "Please try again shortly.",
    es: "Inténtalo de nuevo en un momento.",
  },
  "Erro ao salvar no perfil": {
    en: "Error saving to profile",
    es: "Error al guardar en el perfil",
  },
  "A imagem foi enviada, mas não foi possível salvar no seu perfil.": {
    en: "Image uploaded, but could not be saved to your profile.",
    es: "Se subió la imagen, pero no se pudo guardar en tu perfil.",
  },
  "Navegando como visitante": {
    en: "Browsing as guest",
    es: "Navegando como invitado",
  },
  "Faça login para salvar suas avaliações no Supabase.": {
    en: "Sign in to save your reviews and sync across devices.",
    es: "Inicia sesión para guardar tus reseñas y sincronizarlas.",
  },
  "Salvando capa...": { en: "Saving banner...", es: "Guardando portada..." },
  "Alterar foto de capa": {
    en: "Change banner photo",
    es: "Cambiar foto de portada",
  },
  "Alterar capa": { en: "Change banner", es: "Cambiar portada" },
  "Recusar solicitação": { en: "Decline request", es: "Rechazar solicitud" },
  "As avaliações e atividades desta conta ficam ocultas na sua timeline e em Comunidades.":
    {
      en: "Reviews and activities from this account are hidden from your timeline and Communities.",
      es: "Las reseñas y actividades de esta cuenta quedan ocultas en tu timeline y Comunidades.",
    },
  "Você não pode visualizar as atividades deste perfil no momento.": {
    en: "You cannot view this profile’s activities right now.",
    es: "No puedes ver las actividades de este perfil en este momento.",
  },
  "Todo o Histórico": { en: "All Activity", es: "Todo el Historial" },
  Resposta: { en: "Reply", es: "Respuesta" },
  Comentário: { en: "Comment", es: "Comentario" },
  "Na comunidade de": { en: "In the community of", es: "En la comunidad de" },
  "Nenhuma atividade em comunidades": {
    en: "No community activity yet",
    es: "Sin actividad en comunidades",
  },
  "Comentários e respostas feitos em comunidades de álbuns aparecerão aqui.": {
    en: "Comments and replies made in album communities will appear here.",
    es: "Los comentarios y respuestas en comunidades de álbumes aparecerán aquí.",
  },
  "Cancelar solicitação de amizade": {
    en: "Cancel friend request",
    es: "Cancelar solicitud de amistad",
  },
  "Aceitar solicitação de amizade": {
    en: "Accept friend request",
    es: "Aceptar solicitud de amistad",
  },
  "Adicionar amigo": { en: "Add friend", es: "Añadir amigo" },
  "Deixar de ver atividades na tela inicial": {
    en: "Stop seeing activities on your Home feed",
    es: "Dejar de ver actividades en la pantalla de inicio",
  },
  "Conectar para acompanhar avaliações na tela inicial": {
    en: "Connect to follow reviews on your Home feed",
    es: "Conectar para ver sus reseñas en la pantalla de inicio",
  },
  "Reativar usuário": { en: "Unmute user", es: "Reactivar usuario" },
  "Silenciar usuário": { en: "Mute user", es: "Silenciar usuario" },
  "Voltar a exibir avaliações desta conta no feed": {
    en: "Show reviews from this account in your feed again",
    es: "Volver a mostrar reseñas de esta cuenta en tu feed",
  },
  "Oculta avaliações do seu feed sem desfazer amizade": {
    en: "Hide reviews from your feed without unfriending",
    es: "Oculta reseñas de tu feed sin eliminar la amistad",
  },
  "Desbloquear usuário": { en: "Unblock user", es: "Desbloquear usuario" },
  "Bloquear usuário": { en: "Block user", es: "Bloquear usuario" },
  "Voltar a ver avaliações e permitir conexão": {
    en: "View reviews again and allow connecting",
    es: "Volver a ver reseñas y permitir conexión",
  },
  "Oculta avaliações e remove amizade imediatamente": {
    en: "Hides reviews and immediately removes friendship",
    es: "Oculta reseñas y elimina la amistad de inmediato",
  },
  "Denunciar perfil": { en: "Report profile", es: "Denunciar perfil" },
  "Reportar comportamento abusivo ou spam": {
    en: "Report abusive behavior or spam",
    es: "Reportar comportamiento abusivo o spam",
  },
  "Selecione o motivo da denúncia:": {
    en: "Select the reason for reporting:",
    es: "Selecciona el motivo de la denuncia:",
  },
  "Enviar denúncia": { en: "Submit report", es: "Enviar denuncia" },
  "Alterar foto de avatar": {
    en: "Change avatar photo",
    es: "Cambiar foto de avatar",
  },
  "Escolher da Galeria": {
    en: "Choose from Gallery",
    es: "Elegir de la Galería",
  },
  "Selecione uma imagem salva no seu dispositivo": {
    en: "Select an image saved on your device",
    es: "Selecciona una imagen guardada en tu dispositivo",
  },
  "Tirar Foto com a Câmera": {
    en: "Take Photo with Camera",
    es: "Tomar Foto con la Cámara",
  },
  "Capture uma nova foto agora": {
    en: "Capture a new photo now",
    es: "Captura una nueva foto ahora",
  },

  // === Álbum Detail ===
  "Dê sua nota para o álbum...": {
    en: "Rate this album...",
    es: "Califica este álbum...",
  },
  "💀 Intakável, horrível de ouvir": {
    en: "💀 Unlistenable, awful experience",
    es: "💀 Intragable, horrible de escuchar",
  },
  "🗑️ Muito fraco, total decepção": {
    en: "🗑️ Very weak, total letdown",
    es: "🗑️ Muy flojo, decepción total",
  },
  "😬 Bem ruinzinho, não curti": {
    en: "😬 Pretty bad, didn’t enjoy it",
    es: "😬 Bastante malo, no me gustó",
  },
  "🥱 Meio sem graça, passa batido": {
    en: "🥱 Kind of bland, forgettable",
    es: "🥱 Algo aburrido, pasa desapercibido",
  },
  "😐 Mediano, nada demais": {
    en: "😐 Average, nothing special",
    es: "😐 Normalito, nada del otro mundo",
  },
  "🎧 Bonzinho, dá para curtir": {
    en: "🎧 Pretty decent, enjoyable listen",
    es: "🎧 Bueno, se disfruta bastante",
  },
  "🔥 Muito bom, curti bastante!": {
    en: "🔥 Really good, loved it!",
    es: "🔥 ¡Muy bueno, me gustó mucho!",
  },
  "✨ Incrível, viciante demais": {
    en: "✨ Amazing, super addictive",
    es: "✨ Increíble, muy adictivo",
  },
  "🛐 Obra-prima, perfeito do início ao fim": {
    en: "🛐 Masterpiece, flawless start to finish",
    es: "🛐 Obra maestra, perfecto de principio a fin",
  },
  "🤯 Lendário! Simplesmente impecável!": {
    en: "🤯 Legendary! Simply impeccable!",
    es: "🤯 ¡Legendario! ¡Simplemente impecable!",
  },
  "Avaliação sem comentário escrito.": {
    en: "Rating without written review.",
    es: "Calificación sin reseña escrita.",
  },
  "Erro ao publicar avaliação": {
    en: "Error publishing review",
    es: "Error al publicar reseña",
  },
  "Não foi possível salvar sua avaliação no Supabase. Tente novamente.": {
    en: "Could not save your review. Please try again.",
    es: "No se pudo guardar tu reseña. Inténtalo de nuevo.",
  },
  "Erro ao excluir avaliação": {
    en: "Error deleting review",
    es: "Error al eliminar reseña",
  },
  "Não foi possível excluir sua avaliação. Tente novamente.": {
    en: "Could not delete your review. Please try again.",
    es: "No se pudo eliminar tu reseña. Inténtalo de nuevo.",
  },
  "Tem certeza que deseja excluir sua avaliação? Ela também será removida da timeline.":
    {
      en: "Are you sure you want to delete your review? It will also be removed from the timeline.",
      es: "¿Seguro que deseas eliminar tu reseña? También se eliminará de la timeline.",
    },
  "Erro ao salvar na lista": {
    en: "Error saving to list",
    es: "Error al guardar en la lista",
  },
  "Não foi possível adicionar este álbum à lista. Tente novamente.": {
    en: "Could not add this album to the list. Please try again.",
    es: "No se pudo añadir este álbum a la lista. Inténtalo de nuevo.",
  },
  "Lista criada e álbum adicionado!": {
    en: "List created and album added!",
    es: "¡Lista creada y álbum añadido!",
  },
  "Erro ao criar lista": {
    en: "Error creating list",
    es: "Error al crear lista",
  },
  "Não foi possível criar a lista. Tente novamente.": {
    en: "Could not create the list. Please try again.",
    es: "No se pudo crear la lista. Inténtalo de nuevo.",
  },
  "Álbum não encontrado.": {
    en: "Album not found.",
    es: "Álbum no encontrado.",
  },
  Formato: { en: "Format", es: "Formato" },
  Lançamento: { en: "Release", es: "Lanzamiento" },
  Gênero: { en: "Genre", es: "Género" },
  Ouvintes: { en: "Listeners", es: "Oyentes" },
  "Ainda não avaliado": { en: "Not rated yet", es: "Aún sin calificar" },
  "Dê sua nota e compartilhe suas impressões com os amigos.": {
    en: "Give your rating and share your impressions with friends.",
    es: "Da tu nota y comparte tus impresiones con tus amigos.",
  },
  Avaliar: { en: "Rate", es: "Calificar" },
  "Ouvir no Streaming": {
    en: "Listen on Streaming",
    es: "Escuchar en Streaming",
  },
  "Escolha seu app favorito": {
    en: "Choose your favorite app",
    es: "Elige tu app favorita",
  },
  "Reproduzir álbum": { en: "Play album", es: "Reproducir álbum" },
  "Carregando lista de faixas...": {
    en: "Loading tracklist...",
    es: "Cargando lista de canciones...",
  },
  "Reconhecimento oficial e cerimônias de premiação da indústria da música.": {
    en: "Official recognition and music industry award ceremonies.",
    es: "Reconocimiento oficial y ceremonias de premios de la industria musical.",
  },
  "Consultando premiações e indicações oficiais...": {
    en: "Checking official awards and nominations...",
    es: "Consultando premios y nominaciones oficiales...",
  },
  "Nenhuma premiação oficial registrada para este álbum até o momento.": {
    en: "No official awards registered for this album yet.",
    es: "No hay premios oficiales registrados para este álbum todavía.",
  },
  "Ano:": { en: "Year:", es: "Año:" },
  "Avaliações dos seus amigos sobre este álbum. Toque no perfil para se conectar.":
    {
      en: "Your friends’ reviews for this album. Tap a profile to connect.",
      es: "Reseñas de tus amigos sobre este álbum. Toca un perfil para conectar.",
    },
  "Nenhum dos seus amigos avaliou este álbum ainda.": {
    en: "None of your friends have rated this album yet.",
    es: "Ninguno de tus amigos ha calificado este álbum aún.",
  },
  "Ver mais avaliações dos seus amigos": {
    en: "See more friends’ reviews",
    es: "Ver más reseñas de tus amigos",
  },
  Frente: { en: "Front", es: "Portada" },
  Verso: { en: "Back", es: "Contraportada" },
  "Álbum Avaliado": { en: "Album Rated", es: "Álbum Calificado" },
  "Avaliar Álbum": { en: "Rate Album", es: "Calificar Álbum" },
  Avaliado: { en: "Rated", es: "Calificado" },
  "Ouvido ✓": { en: "Listened ✓", es: "Escuchado ✓" },
  "Já ouvi": { en: "Listened", es: "Ya lo escuché" },
  "Toque na mesma estrela até 9x para ajustar os décimos (ex: 9.1 a 9.9)": {
    en: "Tap the same star up to 9x to fine-tune decimals (e.g., 9.1 to 9.9)",
    es: "Toca la misma estrella hasta 9x para ajustar decimales (ej: 9.1 a 9.9)",
  },
  "Música favorita (opcional)": {
    en: "Favorite track (optional)",
    es: "Canción favorita (opcional)",
  },
  "Carregando faixas do álbum...": {
    en: "Loading album tracks...",
    es: "Cargando canciones del álbum...",
  },
  "✓ Sua avaliação foi publicada com sucesso!": {
    en: "✓ Your review was published successfully!",
    es: "✓ ¡Tu reseña se publicó con éxito!",
  },
  "Compartilhe seus pensamentos sobre este álbum...": {
    en: "Share your thoughts about this album...",
    es: "Comparte tus pensamientos sobre este álbum...",
  },
  "Salvando avaliação...": {
    en: "Saving review...",
    es: "Guardando reseña...",
  },
  "Publicar Avaliação": { en: "Publish Review", es: "Publicar Reseña" },
  "Adicionar a uma Lista": { en: "Add to a List", es: "Añadir a una Lista" },
  "Escolha uma lista para salvar": {
    en: "Choose a list to save to",
    es: "Elige una lista para guardar",
  },
  "Criar nova lista...": {
    en: "Create new list...",
    es: "Crear nueva lista...",
  },
  "Opções do Álbum": { en: "Album Options", es: "Opciones del Álbum" },
  "Comunidade do álbum": { en: "Album community", es: "Comunidad del álbum" },
  "Participe das discussões e comentários sobre este álbum": {
    en: "Join discussions and comments about this album",
    es: "Participa en discusiones y comentarios sobre este álbum",
  },
  "Envie para amigos ou outras redes sociais": {
    en: "Send to friends or other social networks",
    es: "Envía a amigos u otras redes sociales",
  },
  "Você já segue este artista como ídolo": {
    en: "You already follow this artist as an idol",
    es: "Ya sigues a este artista como ídolo",
  },
  "Acompanhe lançamentos e novidades": {
    en: "Follow new releases and updates",
    es: "Sigue lanzamientos y novedades",
  },
  "Ir para o Artista": { en: "Go to Artist", es: "Ir al Artista" },
  "Ver discografia completa de": {
    en: "View full discography of",
    es: "Ver discografía completa de",
  },
  "Organize em suas playlists e listas públicas": {
    en: "Organize into your playlists and public lists",
    es: "Organiza en tus listas y colecciones públicas",
  },
  "Remover dos Favoritos": {
    en: "Remove from Favorites",
    es: "Quitar de Favoritos",
  },
  "Favoritar Álbum": { en: "Favorite Album", es: "Añadir a Favoritos" },
  "Está salvo no seu perfil": {
    en: "Saved on your profile",
    es: "Guardado en tu perfil",
  },
  "Destaque este álbum na sua coleção": {
    en: "Highlight this album in your collection",
    es: "Destaca este álbum en tu colección",
  },
  "Avaliações dos Amigos": { en: "Friends’ Reviews", es: "Reseñas de Amigos" },
  "Nenhuma avaliação de amigos ainda": {
    en: "No friends’ reviews yet",
    es: "Aún no hay reseñas de amigos",
  },

  // === Artista Detail & Gravadora ===
  "Não informada": { en: "Not specified", es: "No informada" },
  "Não informado": { en: "Not specified", es: "No informado" },
  "Informações biográficas ainda não disponíveis para este artista.": {
    en: "Biographical information is not yet available for this artist.",
    es: "Información biográfica aún no disponible para este artista.",
  },
  "Sincronizando...": { en: "Syncing...", es: "Sincronizando..." },
  "Informações do Artista": {
    en: "Artist Information",
    es: "Información del Artista",
  },
  "Detalhes do Artista": { en: "Artist Details", es: "Detalles del Artista" },
  "Artista Verificado Oficial": {
    en: "Official Verified Artist",
    es: "Artista Verificado Oficial",
  },
  "Remover Superfã": { en: "Remove Superfan", es: "Quitar Superfan" },
  "Tornar-se Superfã": { en: "Become Superfan", es: "Volverse Superfan" },
  "EPs & Singles": { en: "EPs & Singles", es: "EPs y Sencillos" },
  "Fãs na Comunidade": { en: "Community Fans", es: "Fans en la Comunidad" },
  "Carregando biografia...": {
    en: "Loading biography...",
    es: "Cargando biografía...",
  },
  "Ver mais álbuns": { en: "See more albums", es: "Ver más álbumes" },
  "Ver mais EPs e Singles": {
    en: "See more EPs & Singles",
    es: "Ver más EPs y Sencillos",
  },
  "Obra:": { en: "Work:", es: "Obra:" },
  "Artistas parecidos com": {
    en: "Artists similar to",
    es: "Artistas similares a",
  },
  "Perfil Verificado •": {
    en: "Verified Profile •",
    es: "Perfil Verificado •",
  },
  "País / Origem": { en: "Country / Origin", es: "País / Origen" },
  "Fonte:": { en: "Source:", es: "Fuente:" },
  Fundação: { en: "Founded", es: "Fundación" },
  "Sede Principal": { en: "Headquarters", es: "Sede Principal" },
  "Grupo / Distribuição": {
    en: "Group / Distribution",
    es: "Grupo / Distribución",
  },
  "Artistas Vinculados": { en: "Signed Artists", es: "Artistas Vinculados" },

  // === Listas, Amigos, Favoritos, Ídolos, Minhas Avaliações ===
  "Nova coleção musical.": {
    en: "New music collection.",
    es: "Nueva colección musical.",
  },
  "Nova Lista": { en: "New List", es: "Nueva Lista" },
  "Nenhuma lista criada ainda": {
    en: "No lists created yet",
    es: "Aún no hay listas creadas",
  },
  "Organize seus álbuns favoritos em coleções personalizadas por humor, ano ou estilo.":
    {
      en: "Organize your favorite albums into custom collections by mood, year, or genre.",
      es: "Organiza tus álbumes favoritos en colecciones personalizadas por ánimo, año o estilo.",
    },
  "Criar minha primeira lista": {
    en: "Create my first list",
    es: "Crear mi primera lista",
  },
  "Criar Nova Lista": { en: "Create New List", es: "Crear Nueva Lista" },
  "Título da lista (ex: Melhores de 2026)": {
    en: "List title (e.g., Best of 2026)",
    es: "Título de la lista (ej: Mejores de 2026)",
  },
  "Descrição da coletânea...": {
    en: "Collection description...",
    es: "Descripción de la colección...",
  },
  "Erro ao adicionar": { en: "Error adding", es: "Error al añadir" },
  "Coleção de álbuns organizados por você.": {
    en: "Collection of albums organized by you.",
    es: "Colección de álbumes organizados por ti.",
  },
  "Erro ao editar lista": {
    en: "Error editing list",
    es: "Error al editar lista",
  },
  "Não foi possível salvar as alterações. Tente novamente.": {
    en: "Could not save changes. Please try again.",
    es: "No se pudieron guardar los cambios. Inténtalo de nuevo.",
  },
  "Erro ao excluir lista": {
    en: "Error deleting list",
    es: "Error al eliminar lista",
  },
  "Não foi possível excluir esta lista. Tente novamente.": {
    en: "Could not delete this list. Please try again.",
    es: "No se pudo eliminar esta lista. Inténtalo de nuevo.",
  },
  "Excluir lista": { en: "Delete list", es: "Eliminar lista" },
  "Adicionar Álbum": { en: "Add Album", es: "Añadir Álbum" },
  "Lista Musical": { en: "Music List", es: "Lista Musical" },
  "Editar lista": { en: "Edit list", es: "Editar lista" },
  "Editar Lista": { en: "Edit List", es: "Editar Lista" },
  "Nenhum álbum adicionado ainda": {
    en: "No albums added yet",
    es: "Aún no se han añadido álbumes",
  },
  "Busque seus álbuns favoritos e adicione-os diretamente nesta lista!": {
    en: "Search for your favorite albums and add them directly to this list!",
    es: "¡Busca tus álbumes favoritos y añádelos directamente a esta lista!",
  },
  "Remover álbum da lista": {
    en: "Remove album from list",
    es: "Quitar álbum de la lista",
  },
  "Buscar álbum ou artista...": {
    en: "Search album or artist...",
    es: "Buscar álbum o artista...",
  },
  "Buscando álbuns...": {
    en: "Searching albums...",
    es: "Buscando álbumes...",
  },
  "Álbuns populares para adicionar": {
    en: "Popular albums to add",
    es: "Álbumes populares para añadir",
  },
  "Procurando álbuns no catálogo...": {
    en: "Searching albums in catalog...",
    es: "Buscando álbumes en el catálogo...",
  },
  "Nenhum álbum encontrado para essa busca.": {
    en: "No albums found for this search.",
    es: "No se encontraron álbumes para esta búsqueda.",
  },
  "Digite o nome de um álbum ou artista acima.": {
    en: "Type an album or artist name above.",
    es: "Escribe el nombre de un álbum o artista arriba.",
  },
  "Na lista": { en: "In list", es: "En la lista" },
  "Título da lista": { en: "List title", es: "Título de la lista" },
  "Remover amigo": { en: "Remove friend", es: "Eliminar amigo" },
  "Aceitar solicitação": { en: "Accept request", es: "Aceptar solicitud" },
  "Você ainda não tem amigos conectados": {
    en: "You don’t have any connected friends yet",
    es: "Aún no tienes amigos conectados",
  },
  "Explore perfis na aba Comunidades e toque em Adicionar amigo para acompanhar as avaliações deles na tela inicial.":
    {
      en: "Explore profiles in the Communities tab and tap Add Friend to follow their reviews on Home.",
      es: "Explora perfiles en Comunidades y toca Añadir amigo para ver sus reseñas en Inicio.",
    },
  "Nenhum álbum favoritado ainda.": {
    en: "No favorite albums yet.",
    es: "Aún no hay álbumes favoritos.",
  },
  "Nenhum artista seguido ainda": {
    en: "No followed artists yet",
    es: "Aún no sigues a ningún artista",
  },
  "Siga seus artistas favoritos ou torne-se superfã para vê-los aqui.": {
    en: "Follow your favorite artists or become a superfan to see them here.",
    es: "Sigue a tus artistas favoritos o vuélvete superfan para verlos aquí.",
  },
  "Você ainda não publicou nenhuma avaliação.": {
    en: "You haven’t published any reviews yet.",
    es: "Aún no has publicado ninguna reseña.",
  },

  // === Auth & Forgot Password ===
  "Por favor, informe seu endereço de e-mail.": {
    en: "Please enter your email address.",
    es: "Por favor, ingresa tu correo electrónico.",
  },
  "Por favor, insira um endereço de e-mail válido.": {
    en: "Please enter a valid email address.",
    es: "Por favor, ingresa un correo electrónico válido.",
  },
  "Por favor, insira sua senha.": {
    en: "Please enter your password.",
    es: "Por favor, ingresa tu contraseña.",
  },
  "A senha deve conter no mínimo 6 caracteres.": {
    en: "Password must be at least 6 characters long.",
    es: "La contraseña debe tener al menos 6 caracteres.",
  },
  "Por favor, informe seu nome completo.": {
    en: "Please enter your full name.",
    es: "Por favor, ingresa tu nombre completo.",
  },
  "O username deve ter no mínimo 3 caracteres alfanuméricos.": {
    en: "Username must have at least 3 alphanumeric characters.",
    es: "El usuario debe tener al menos 3 caracteres alfanuméricos.",
  },
  "As senhas digitadas não coincidem. Verifique e tente novamente.": {
    en: "The entered passwords do not match. Please try again.",
    es: "Las contraseñas no coinciden. Verifica e inténtalo de nuevo.",
  },
  "Você precisa aceitar os Termos de Uso e a Política de Privacidade.": {
    en: "You must accept the Terms of Use and Privacy Policy.",
    es: "Debes aceptar los Términos de Uso y la Política de Privacidad.",
  },
  "Login realizado com sucesso! Bem-vindo(a) de volta.": {
    en: "Signed in successfully! Welcome back.",
    es: "¡Inicio de sesión exitoso! Bienvenido(a) de nuevo.",
  },
  "Código 2FA inválido.": {
    en: "Invalid 2FA code.",
    es: "Código 2FA inválido.",
  },
  "Não foi possível realizar o login.": {
    en: "Could not sign in.",
    es: "No se pudo iniciar sesión.",
  },
  "Erro ao entrar": { en: "Sign in error", es: "Error al entrar" },
  "Conta criada com sucesso! Seja bem-vindo(a) ao Musicpostr.": {
    en: "Account created successfully! Welcome to Musicpostr.",
    es: "¡Cuenta creada con éxito! Bienvenido(a) a Musicpostr.",
  },
  "Conta criada! Confirme seu e-mail para entrar no Musicpostr.": {
    en: "Account created! Confirm your email to sign in to Musicpostr.",
    es: "¡Cuenta creada! Confirma tu correo para entrar a Musicpostr.",
  },
  "Não foi possível criar a sua conta.": {
    en: "Could not create your account.",
    es: "No se pudo crear tu cuenta.",
  },
  "Erro ao cadastrar": { en: "Sign up error", es: "Error al registrarse" },
  "Não foi possível autenticar com o Google.": {
    en: "Could not authenticate with Google.",
    es: "No se pudo autenticar con Google.",
  },
  "Conectado com Google com sucesso!": {
    en: "Connected with Google successfully!",
    es: "¡Conectado con Google con éxito!",
  },
  "Erro ao autenticar com o Google.": {
    en: "Error authenticating with Google.",
    es: "Error al autenticar con Google.",
  },
  "Conecte-se para avaliar álbuns, seguir seus ídolos e interagir com a comunidade.":
    {
      en: "Sign in to rate albums, follow your idols, and engage with the community.",
      es: "Conéctate para calificar álbumes, seguir a tus ídolos e interactuar con la comunidad.",
    },
  "Crie sua conta gratuita e comece sua jornada de descobertas e resenhas musicais.":
    {
      en: "Create your free account and start discovering and reviewing music.",
      es: "Crea tu cuenta gratuita y comienza tu viaje de descubrimientos y reseñas musicales.",
    },
  "Continuar com o Google": {
    en: "Continue with Google",
    es: "Continuar con Google",
  },
  "Cadastrar com o Google": {
    en: "Sign up with Google",
    es: "Registrarse con Google",
  },
  "ou com seu e-mail": { en: "or with your email", es: "o con tu correo" },
  "Nome Completo": { en: "Full Name", es: "Nombre Completo" },
  "Ex: Ana Beatriz": { en: "e.g., Alex Morgan", es: "Ej: Ana Sofía" },
  "Nome de Usuário (@)": { en: "Username (@)", es: "Nombre de Usuario (@)" },
  "Endereço de E-mail": { en: "Email Address", es: "Correo Electrónico" },
  Senha: { en: "Password", es: "Contraseña" },
  "Esqueceu a senha?": {
    en: "Forgot password?",
    es: "¿Olvidaste tu contraseña?",
  },
  "Mínimo de 6 caracteres": {
    en: "At least 6 characters",
    es: "Mínimo 6 caracteres",
  },
  "Mínimo 6 caracteres": {
    en: "At least 6 characters",
    es: "Mínimo 6 caracteres",
  },
  "Repita a mesma senha": {
    en: "Repeat the same password",
    es: "Repite la misma contraseña",
  },
  "Concordo com os": { en: "I agree to the", es: "Acepto los" },
  "Termos de Serviço": { en: "Terms of Service", es: "Términos de Servicio" },
  "Política de Privacidade": {
    en: "Privacy Policy",
    es: "Política de Privacidad",
  },
  "Entrar no Musicpostr": {
    en: "Sign in to Musicpostr",
    es: "Entrar en Musicpostr",
  },
  "Criar Minha Conta Gratuita": {
    en: "Create My Free Account",
    es: "Crear Mi Cuenta Gratuita",
  },
  "Digite o código de 6 dígitos gerado pelo seu aplicativo autenticador:": {
    en: "Enter the 6-digit code generated by your authenticator app:",
    es: "Ingresa el código de 6 dígitos generado por tu app autenticadora:",
  },
  "Informe o e-mail cadastrado na sua conta.": {
    en: "Enter the email registered on your account.",
    es: "Ingresa el correo registrado en tu cuenta.",
  },
  "Digite um endereço de e-mail válido.": {
    en: "Enter a valid email address.",
    es: "Ingresa una dirección de correo válida.",
  },
  "Não foi possível enviar o e-mail de recuperação. Tente novamente.": {
    en: "Could not send recovery email. Please try again.",
    es: "No se pudo enviar el correo de recuperación. Inténtalo de nuevo.",
  },
  "Informe o código de 6 dígitos enviado para o seu e-mail.": {
    en: "Enter the 6-digit code sent to your email.",
    es: "Ingresa el código de 6 dígitos enviado a tu correo.",
  },
  "A nova senha deve ter no mínimo 6 caracteres.": {
    en: "New password must be at least 6 characters.",
    es: "La nueva contraseña debe tener al menos 6 caracteres.",
  },
  "As senhas digitadas não coincidem.": {
    en: "Passwords do not match.",
    es: "Las contraseñas no coinciden.",
  },
  "Senha redefinida com sucesso! Redirecionando...": {
    en: "Password reset successfully! Redirecting...",
    es: "¡Contraseña restablecida con éxito! Redirigiendo...",
  },
  "Código inválido ou expirado. Solicite um novo código.": {
    en: "Invalid or expired code. Request a new one.",
    es: "Código inválido o expirado. Solicita uno nuevo.",
  },
  "Acesso recuperado com sucesso! Redirecionando...": {
    en: "Access recovered successfully! Redirecting...",
    es: "¡Acceso recuperado con éxito! Redirigiendo...",
  },
  "Não foi possível recuperar acesso com o Google.": {
    en: "Could not recover access with Google.",
    es: "No se pudo recuperar el acceso con Google.",
  },
  "Erro ao recuperar acesso com o Google.": {
    en: "Error recovering access with Google.",
    es: "Error al recuperar el acceso con Google.",
  },
  "Recuperar Conta": { en: "Recover Account", es: "Recuperar Cuenta" },
  "Escolha um dos métodos disponíveis para redefinir sua senha ou recuperar o acesso à sua conta.":
    {
      en: "Choose one of the available methods to reset your password or recover access to your account.",
      es: "Elige uno de los métodos disponibles para restablecer tu contraseña o recuperar el acceso.",
    },
  "Redefinir Senha": { en: "Reset Password", es: "Restablecer Contraseña" },
  "Código E-mail": { en: "Email Code", es: "Código Correo" },
  "Conta Google": { en: "Google Account", es: "Cuenta Google" },
  "Se você criou ou vinculou sua conta do Musicpostr com o Google, entre diretamente abaixo sem precisar de senha:":
    {
      en: "If you created or linked your Musicpostr account with Google, sign in directly below without a password:",
      es: "Si creaste o vinculaste tu cuenta de Musicpostr con Google, entra directamente abajo sin contraseña:",
    },
  "Recuperar acesso com Google": {
    en: "Recover access with Google",
    es: "Recuperar acceso con Google",
  },
  "Informe o e-mail da sua conta para receber um código de verificação e definir uma nova senha.":
    {
      en: "Enter your account email to receive a verification code and set a new password.",
      es: "Ingresa el correo de tu cuenta para recibir un código de verificación y definir una nueva contraseña.",
    },
  "Informe seu e-mail cadastrado para receber um código temporário e acessar sua conta sem senha.":
    {
      en: "Enter your registered email to receive a temporary code and access your account without a password.",
      es: "Ingresa tu correo registrado para recibir un código temporal y acceder sin contraseña.",
    },
  "E-mail cadastrado": { en: "Registered email", es: "Correo registrado" },
  "Enviar código de redefinição": {
    en: "Send reset code",
    es: "Enviar código de restablecimiento",
  },
  "Enviar código de acesso": {
    en: "Send access code",
    es: "Enviar código de acceso",
  },
  "Código de verificação (6 dígitos)": {
    en: "Verification code (6 digits)",
    es: "Código de verificación (6 dígitos)",
  },
  "Reenviar código": { en: "Resend code", es: "Reenviar código" },
  "Nova Senha": { en: "New Password", es: "Nueva Contraseña" },
  "Confirmar Nova Senha": {
    en: "Confirm New Password",
    es: "Confirmar Nueva Contraseña",
  },
  "Repita a nova senha": {
    en: "Repeat new password",
    es: "Repite la nueva contraseña",
  },
  "Redefinir Senha e Entrar": {
    en: "Reset Password & Sign In",
    es: "Restablecer Contraseña y Entrar",
  },
  "Confirmar Código e Entrar": {
    en: "Confirm Code & Sign In",
    es: "Confirmar Código y Entrar",
  },

  // === ShareableReviewCard ===
  Grafite: { en: "Graphite", es: "Grafito" },
  Blur: { en: "Blur", es: "Desenfoque" },
  Roxo: { en: "Purple", es: "Morado" },
  Azul: { en: "Blue", es: "Azul" },
  Verde: { en: "Green", es: "Verde" },
  Vinho: { en: "Burgundy", es: "Vino" },
  Claro: { en: "Light", es: "Claro" },
  "Permissão necessária": {
    en: "Permission required",
    es: "Permiso necesario",
  },
  "Permita o acesso à galeria nas configurações do dispositivo para salvar a imagem.":
    {
      en: "Allow gallery access in device settings to save the image.",
      es: "Permite el acceso a la galería en la configuración del dispositivo para guardar la imagen.",
    },
  "Imagem salva!": { en: "Image saved!", es: "¡Imagen guardada!" },
  "O card foi salvo diretamente na sua galeria.": {
    en: "The card was saved directly to your gallery.",
    es: "La tarjeta se guardó directamente en tu galería.",
  },
  "Não foi possível salvar na galeria": {
    en: "Could not save to gallery",
    es: "No se pudo guardar en la galería",
  },
  "Não foi possível gerar a imagem": {
    en: "Could not generate image",
    es: "No se pudo generar la imagen",
  },
  "Story (9:16)": { en: "Story (9:16)", es: "Story (9:16)" },
  "Publicação (4:5)": { en: "Post (4:5)", es: "Publicación (4:5)" },
  "Story 9:16": { en: "Story 9:16", es: "Story 9:16" },
  "Publicação 4:5": { en: "Post 4:5", es: "Publicación 4:5" },
  "Gerando card...": { en: "Generating card...", es: "Generando tarjeta..." },
  "Salvando na galeria...": {
    en: "Saving to gallery...",
    es: "Guardando en la galería...",
  },
  "Salvo na galeria!": {
    en: "Saved to gallery!",
    es: "¡Guardado en la galería!",
  },
  "Salvar como imagem": { en: "Save as image", es: "Guardar como imagen" },
  "Outros Aplicativos": { en: "Other Apps", es: "Otras Aplicaciones" },
  "WhatsApp, X, Telegram e mais": {
    en: "WhatsApp, X, Telegram & more",
    es: "WhatsApp, X, Telegram y más",
  },

  // === Configurações (Settings restantes) ===
  "Faça login para enviar fotos de avatar e capa.": {
    en: "Sign in to upload avatar and banner photos.",
    es: "Inicia sesión para subir fotos de avatar y portada.",
  },
  "Não foi possível enviar a imagem.": {
    en: "Could not upload the image.",
    es: "No se pudo subir la imagen.",
  },
  "Foto de avatar atualizada com sucesso!": {
    en: "Avatar photo updated successfully!",
    es: "¡Foto de avatar actualizada con éxito!",
  },
  "Foto de capa atualizada com sucesso!": {
    en: "Banner photo updated successfully!",
    es: "¡Foto de portada actualizada con éxito!",
  },
  "Imagem enviada, mas houve erro ao salvar no perfil.": {
    en: "Image uploaded, but failed to save to profile.",
    es: "Imagen subida, pero hubo un error al guardar en el perfil.",
  },
  "O username deve ter pelo menos 3 caracteres sem espaços.": {
    en: "Username must be at least 3 characters with no spaces.",
    es: "El usuario debe tener al menos 3 caracteres sin espacios.",
  },
  "Preferências locais salvas com sucesso!": {
    en: "Local preferences saved successfully!",
    es: "¡Preferencias locales guardadas con éxito!",
  },
  "Este @username já está em uso. Escolha outro.": {
    en: "This @username is already taken. Choose another one.",
    es: "Este @username ya está en uso. Elige otro.",
  },
  "Houve um erro ao salvar suas alterações no servidor.": {
    en: "There was an error saving your changes to the server.",
    es: "Hubo un error al guardar tus cambios en el servidor.",
  },
  "Faça login para alterar sua senha.": {
    en: "Sign in to change your password.",
    es: "Inicia sesión para cambiar tu contraseña.",
  },
  "A nova senha deve ter pelo menos 6 caracteres.": {
    en: "The new password must be at least 6 characters.",
    es: "La nueva contraseña debe tener al menos 6 caracteres.",
  },
  "A confirmação da nova senha não coincide.": {
    en: "New password confirmation does not match.",
    es: "La confirmación de la nueva contraseña no coincide.",
  },
  "A senha atual informada está incorreta.": {
    en: "The current password entered is incorrect.",
    es: "La contraseña actual ingresada es incorrecta.",
  },
  "Senha atualizada com sucesso!": {
    en: "Password updated successfully!",
    es: "¡Contraseña actualizada con éxito!",
  },
  "Faça login para gerenciar a autenticação em dois fatores.": {
    en: "Sign in to manage two-factor authentication.",
    es: "Inicia sesión para gestionar la autenticación en dos factores.",
  },
  "Não foi possível iniciar o 2FA.": {
    en: "Could not start 2FA setup.",
    es: "No se pudo iniciar la configuración de 2FA.",
  },
  "Não foi possível desativar o 2FA.": {
    en: "Could not disable 2FA.",
    es: "No se pudo desactivar el 2FA.",
  },
  "Autenticação em dois fatores desativada.": {
    en: "Two-factor authentication disabled.",
    es: "Autenticación en dos factores desactivada.",
  },
  "Deseja realmente desativar a autenticação em dois fatores (2FA)?": {
    en: "Are you sure you want to disable two-factor authentication (2FA)?",
    es: "¿Seguro que deseas desactivar la autenticación en dos factores (2FA)?",
  },
  "Desativar 2FA": { en: "Disable 2FA", es: "Desactivar 2FA" },
  "Deseja realmente desativar a autenticação em dois fatores da sua conta?": {
    en: "Do you really want to disable two-factor authentication on your account?",
    es: "¿Realmente deseas desactivar la autenticación en dos factores de tu cuenta?",
  },
  "Código inválido.": { en: "Invalid code.", es: "Código inválido." },
  "Autenticação em dois fatores (2FA) ativada com sucesso!": {
    en: "Two-factor authentication (2FA) enabled successfully!",
    es: "¡Autenticación en dos factores (2FA) activada con éxito!",
  },
  "Cadastre um e-mail na seção Conta & Conexões para receber alertas.": {
    en: "Register an email under Account & Connections to receive alerts.",
    es: "Registra un correo en Cuenta y Conexiones para recibir alertas.",
  },
  "Não foi possível enviar o alerta de teste.": {
    en: "Could not send test alert.",
    es: "No se pudo enviar la alerta de prueba.",
  },
  Conta: { en: "Account", es: "Cuenta" },
  "Faça login para vincular sua conta Google.": {
    en: "Sign in to link your Google account.",
    es: "Inicia sesión para vincular tu cuenta de Google.",
  },
  "Conta Google desvinculada das preferências do perfil.": {
    en: "Google account unlinked from profile preferences.",
    es: "Cuenta de Google desvinculada de las preferencias del perfil.",
  },
  "Conta Google conectada com sucesso!": {
    en: "Google account connected successfully!",
    es: "¡Cuenta de Google conectada con éxito!",
  },
  Sessão: { en: "Session", es: "Sesión" },
  "Faça login para gerenciar sessões ativas.": {
    en: "Sign in to manage active sessions.",
    es: "Inicia sesión para gestionar sesiones activas.",
  },
  "Outras sessões conectadas foram encerradas.": {
    en: "All other connected sessions have been signed out.",
    es: "Se cerraron todas las demás sesiones conectadas.",
  },
  "Cache de imagens e dados temporários limpo com sucesso!": {
    en: "Image cache and temporary data cleared successfully!",
    es: "¡Caché de imágenes y datos temporales limpiada con éxito!",
  },
  "Arquivo JSON exportado com sucesso!": {
    en: "JSON file exported successfully!",
    es: "¡Archivo JSON exportado con éxito!",
  },
  "Meus dados do Musicpostr (LGPD)": {
    en: "My Musicpostr Data Export",
    es: "Mis datos de Musicpostr",
  },
  "Exportação de dados concluída!": {
    en: "Data export completed!",
    es: "¡Exportación de datos completada!",
  },
  "Não foi possível exportar seus dados agora.": {
    en: "Could not export your data right now.",
    es: "No se pudieron exportar tus datos ahora.",
  },
  "Esta ação remove suas avaliações, publicações, listas, favoritos e amizades de forma irreversível e encerra sua sessão. Deseja prosseguir?":
    {
      en: "This action permanently deletes your reviews, posts, lists, favorites, and friendships, and signs you out. Proceed?",
      es: "Esta acción elimina permanentemente tus reseñas, publicaciones, listas, favoritos y amistades y cierra tu sesión. ¿Continuar?",
    },
  "Seu perfil ficará privado e sua sessão será encerrada até que você faça login novamente. Deseja desativar agora?":
    {
      en: "Your profile will become private and you will be signed out until your next login. Deactivate now?",
      es: "Tu perfil pasará a privado y se cerrará tu sesión hasta tu próximo inicio. ¿Desactivar ahora?",
    },
  "Não foi possível concluir esta ação. Tente novamente.": {
    en: "Could not complete this action. Please try again.",
    es: "No se pudo completar esta acción. Inténtalo de nuevo.",
  },
  "Excluir Conta Permanentemente": {
    en: "Delete Account Permanently",
    es: "Eliminar Cuenta Permanentemente",
  },
  "Desativar Conta Temporariamente": {
    en: "Temporarily Deactivate Account",
    es: "Desactivar Cuenta Temporalmente",
  },
  "Excluir Agora": { en: "Delete Now", es: "Eliminar Ahora" },
  "Navegador Web": { en: "Web Browser", es: "Navegador Web" },
  "Dispositivo Atual": { en: "Current Device", es: "Dispositivo Actual" },
  "Não autenticado": { en: "Not signed in", es: "No autenticado" },
  "Seu nome público": { en: "Your public name", es: "Tu nombre público" },
  "Ex: ele/dele, ela/dela, elu/delu": {
    en: "e.g., he/him, she/her, they/them",
    es: "Ej: él, ella, elle",
  },
  "Ex: São Paulo, BR": { en: "e.g., New York, US", es: "Ej: Madrid, ES" },
  "Fale sobre seus gêneros, artistas e álbuns favoritos...": {
    en: "Tell us about your favorite genres, artists, and albums...",
    es: "Cuéntanos sobre tus géneros, artistas y álbumes favoritos...",
  },
  "Perfil e links salvos com sucesso!": {
    en: "Profile and links saved successfully!",
    es: "¡Perfil y enlaces guardados con éxito!",
  },
  "Dados cadastrais, provedores de login e integrações com serviços musicais.":
    {
      en: "Account info, sign-in providers, and music service integrations.",
      es: "Datos de cuenta, proveedores de inicio de sesión e integraciones musicales.",
    },
  "Dados de Contato": { en: "Contact Details", es: "Datos de Contacto" },
  "E-mail": { en: "Email", es: "Correo electrónico" },
  Telefone: { en: "Phone", es: "Teléfono" },
  "Contas Vinculadas": { en: "Linked Accounts", es: "Cuentas Vinculadas" },
  "Conecte provedores de login rápido e plataformas de música.": {
    en: "Connect quick sign-in providers and music platforms.",
    es: "Conecta proveedores de acceso rápido y plataformas de música.",
  },
  "Login rápido com sua conta Google.": {
    en: "Quick sign-in with your Google account.",
    es: "Inicio de sesión rápido con tu cuenta de Google.",
  },
  "Importe favoritos e sincronize álbuns ouvidos.": {
    en: "Import favorites and sync listened albums.",
    es: "Importa favoritos y sincroniza álbumes escuchados.",
  },
  "Sincronize scrobbles e estatísticas de audição.": {
    en: "Sync scrobbles and listening statistics.",
    es: "Sincroniza scrobbles y estadísticas de escucha.",
  },
  "Detalhes da Conta": { en: "Account Details", es: "Detalles de la Cuenta" },
  "ID da Conta": { en: "Account ID", es: "ID de Cuenta" },
  "Provedor Principal": { en: "Primary Provider", es: "Proveedor Principal" },
  "Membro desde": { en: "Member since", es: "Miembro desde" },
  "Salvar Dados da Conta": {
    en: "Save Account Details",
    es: "Guardar Datos de la Cuenta",
  },
  "Dados da conta salvos com sucesso!": {
    en: "Account details saved successfully!",
    es: "¡Datos de la cuenta guardados con éxito!",
  },
  "Senha Atual": { en: "Current Password", es: "Contraseña Actual" },
  "Ativo via aplicativo autenticador (TOTP). Código exigido a cada novo login.":
    {
      en: "Active via authenticator app (TOTP). Code required on every new sign-in.",
      es: "Activo vía app autenticadora (TOTP). Se solicitará código en cada nuevo acceso.",
    },
  "Testar Alerta no E-mail Cadastrado": {
    en: "Test Alert on Registered Email",
    es: "Probar Alerta en el Correo Registrado",
  },
  "Atividades Recentes de Login": {
    en: "Recent Login Activity",
    es: "Actividad Reciente de Inicio de Sesión",
  },
  "Configurações salvas com sucesso!": {
    en: "Security settings saved successfully!",
    es: "¡Configuración de seguridad guardada con éxito!",
  },
  "Preferências de privacidade salvas com sucesso!": {
    en: "Privacy preferences saved successfully!",
    es: "¡Preferencias de privacidad guardadas con éxito!",
  },
  "Usuários bloqueados não podem ver seu perfil nem interagir com você.": {
    en: "Blocked users cannot view your profile or interact with you.",
    es: "Los usuarios bloqueados no pueden ver tu perfil ni interactuar contigo.",
  },
  "Adicionar @username para bloquear": {
    en: "Add @username to block",
    es: "Añadir @usuario para bloquear",
  },
  "Nenhuma conta bloqueada no momento.": {
    en: "No blocked accounts right now.",
    es: "No hay cuentas bloqueadas por ahora.",
  },
  "Oculte publicações e reviews do seu feed sem deixar de seguir.": {
    en: "Hide posts and reviews from your feed without unfollowing.",
    es: "Oculta publicaciones y reseñas de tu feed sin dejar de seguir.",
  },
  "Adicionar @username para silenciar": {
    en: "Add @username to mute",
    es: "Añadir @usuario para silenciar",
  },
  "Nenhuma conta silenciada.": {
    en: "No muted accounts.",
    es: "Ninguna cuenta silenciada.",
  },
  "Ocultar automaticamente comentários e reviews que contenham estes termos.": {
    en: "Automatically hide comments and reviews containing these terms.",
    es: "Ocultar automáticamente comentarios y reseñas con estos términos.",
  },
  "Ex: spoiler, vazamento...": {
    en: "e.g., spoiler, leak...",
    es: "Ej: spoiler, filtración...",
  },
  "Nenhum termo silenciado.": {
    en: "No muted terms.",
    es: "Ningún término silenciado.",
  },
  "1 hora": { en: "1 hour", es: "1 hora" },
  "2 horas": { en: "2 hours", es: "2 horas" },
  "Prefências salvas com sucesso!": {
    en: "Moderation & well-being settings saved!",
    es: "¡Configuración de moderación y bienestar guardada!",
  },
  "Preferências de notificação salvas com sucesso!": {
    en: "Notification preferences saved successfully!",
    es: "¡Preferencias de notificación guardadas con éxito!",
  },
  "Atividades exibidas em cards com capa em destaque e bordas arredondadas.": {
    en: "Activities displayed in rounded cards with featured album artwork.",
    es: "Actividades mostradas en tarjetas redondeadas con portada destacada.",
  },
  "Grande (Rede Social)": {
    en: "Large (Social Feed)",
    es: "Grande (Red Social)",
  },
  "Exibição em modo feed de rede social, de ponta a ponta e separadas por linhas.":
    {
      en: "Full-width social feed display separated by clean dividers.",
      es: "Visualización estilo feed social de borde a borde separada por líneas.",
    },
  "Exibição pequena dos cards de atividade com miniatura para navegar mais rápido.":
    {
      en: "Compact activity cards with thumbnails for faster browsing.",
      es: "Tarjetas compactas con miniatura para navegar más rápido.",
    },
  Automática: { en: "Automatic", es: "Automática" },
  "Alta (HD)": { en: "High (HD)", es: "Alta (HD)" },
  "Economia de Dados": { en: "Data Saver", es: "Ahorro de Datos" },
  "5 Estrelas (0.5)": { en: "5 Stars (0.5)", es: "5 Estrellas (0.5)" },
  "0 a 10": { en: "0 to 10", es: "0 a 10" },
  "0 a 100": { en: "0 to 100", es: "0 a 100" },
  "Preferências de aparência e idioma salvas com sucesso!": {
    en: "Appearance & language preferences saved successfully!",
    es: "¡Preferencias de apariencia e idioma guardadas con éxito!",
  },
  "Central de Ajuda & Suporte": {
    en: "Help Center & Support",
    es: "Centro de Ayuda y Soporte",
  },
  "Dúvidas frequentes ou reportar um problema técnico": {
    en: "FAQs or report a technical issue",
    es: "Preguntas frecuentes o reportar un problema técnico",
  },
  "Precisa de ajuda ou encontrou um problema técnico no Musicpostr? Envie um e-mail para nossa equipe em suporte@musicpostr.app informando seu @username e o ocorrido.":
    {
      en: "Need help or found a bug in Musicpostr? Email our team at suporte@musicpostr.app with your @username and issue details.",
      es: "¿Necesitas ayuda o encontraste un fallo en Musicpostr? Escribe a suporte@musicpostr.app indicando tu @usuario y el problema.",
    },
  "Enviar E-mail ao Suporte": {
    en: "Email Support",
    es: "Enviar Correo a Soporte",
  },
  "Termos de Uso": { en: "Terms of Use", es: "Términos de Uso" },
  "Regras de utilização da plataforma Musicpostr": {
    en: "Platform rules for using Musicpostr",
    es: "Reglas de uso de la plataforma Musicpostr",
  },
  "Ao utilizar o Musicpostr, você concorda em respeitar direitos autorais, publicar avaliações genuínas sobre álbuns e artistas, manter a segurança de suas credenciais e seguir nossas diretrizes comunitárias.":
    {
      en: "By using Musicpostr, you agree to respect copyrights, publish genuine reviews about albums and artists, keep your credentials secure, and follow our community guidelines.",
      es: "Al usar Musicpostr, aceptas respetar los derechos de autor, publicar reseñas genuinas sobre álbumes y artistas, proteger tus credenciales y seguir nuestras normas comunitarias.",
    },
  "Como coletamos, protegemos e utilizamos seus dados": {
    en: "How we collect, protect, and use your data",
    es: "Cómo recopilamos, protegemos y usamos tus datos",
  },
  "Seus dados são protegidos com autenticação segura, criptografia em trânsito e controles granulares de visibilidade. Conforme a LGPD, você pode exportar uma cópia completa dos seus dados ou excluir sua conta a qualquer momento.":
    {
      en: "Your data is protected with secure authentication, encryption in transit, and granular visibility controls. You can export a full copy of your data or delete your account at any time.",
      es: "Tus datos están protegidos con autenticación segura, cifrado en tránsito y controles de visibilidad. Puedes exportar una copia completa de tus datos o eliminar tu cuenta en cualquier momento.",
    },
  "Diretrizes da Comunidade": {
    en: "Community Guidelines",
    es: "Normas de la Comunidad",
  },
  "Boas práticas de convivência e respeito nas reviews": {
    en: "Best practices for respectful music discussions",
    es: "Buenas prácticas de convivencia y respeto en las reseñas",
  },
  "Valorize críticas construtivas e a paixão pela música. Assédio, discurso de ódio, spam, contas falsas e spoilers sem aviso não são permitidos e podem resultar em suspensão.":
    {
      en: "Value constructive criticism and passion for music. Harassment, hate speech, spam, fake accounts, and unmarked spoilers are prohibited and may result in suspension.",
      es: "Valora la crítica constructiva y la pasión por la música. El acoso, discurso de odio, spam, cuentas falsas y spoilers sin aviso no están permitidos y pueden conllevar suspensión.",
    },
  Versão: { en: "Version", es: "Versión" },
  Plataforma: { en: "Platform", es: "Plataforma" },
  Dispositivo: { en: "Device", es: "Dispositivo" },
  "Uso Hoje": { en: "Usage Today", es: "Uso Hoy" },
  "O Musicpostr é uma rede social interativa para catalogar, avaliar e descobrir álbuns musicais com a comunidade.":
    {
      en: "Musicpostr is an interactive social network to catalog, rate, and discover music albums with the community.",
      es: "Musicpostr es una red social interactiva para catalogar, calificar y descubrir álbumes musicales con la comunidad.",
    },
  "Ações sensíveis que afetam o acesso à sua conta.": {
    en: "Sensitive actions that affect access to your account.",
    es: "Acciones sensibles que afectan el acceso a tu cuenta.",
  },
  "Oculta seu perfil até o próximo login": {
    en: "Hides your profile until your next sign-in",
    es: "Oculta tu perfil hasta el próximo inicio de sesión",
  },
  "Remove definitivamente seu perfil, reviews e listas": {
    en: "Permanently removes your profile, reviews, and lists",
    es: "Elimina definitivamente tu perfil, reseñas y listas",
  },
  "Configurar 2FA": { en: "Set Up 2FA", es: "Configurar 2FA" },
  "Adicione a chave secreta abaixo ao seu aplicativo autenticador (Google Authenticator, Authy ou 1Password) e digite o código de 6 dígitos gerado:":
    {
      en: "Add the secret key below to your authenticator app (Google Authenticator, Authy, or 1Password) and enter the 6-digit code generated:",
      es: "Añade la clave secreta abajo a tu app autenticadora (Google Authenticator, Authy o 1Password) e ingresa el código de 6 dígitos generado:",
    },
  "Confirmar e Ativar 2FA": {
    en: "Confirm & Enable 2FA",
    es: "Confirmar y Activar 2FA",
  },
  "Site Pessoal / Portfólio": {
    en: "Personal Website / Portfolio",
    es: "Sitio Personal / Portafolio",
  },
  Selecionar: { en: "Select", es: "Seleccionar" },
  "Selecionar todas": { en: "Select all", es: "Seleccionar todas" },
  Desmarcar: { en: "Deselect", es: "Desmarcar" },
  selecionada: { en: "selected", es: "seleccionada" },
  selecionadas: { en: "selected", es: "seleccionadas" },
  "Excluir notificações": {
    en: "Delete notifications",
    es: "Eliminar notificaciones",
  },
  "Deseja excluir a notificação selecionada?": {
    en: "Do you want to delete the selected notification?",
    es: "¿Deseas eliminar la notificación seleccionada?",
  },
  "Deseja excluir": { en: "Do you want to delete", es: "¿Deseas eliminar" },
  "notificações selecionadas": {
    en: "selected notifications",
    es: "notificaciones seleccionadas",
  },
  "Use as estrelas ou -0.1 / +0.1 para notas de 1.0 a 10.0 (ex: 1.2, 3.5, 9.4)":
    {
      en: "Use the stars or -0.1 / +0.1 for ratings from 1.0 to 10.0 (e.g. 1.2, 3.5, 9.4)",
      es: "Usa las estrellas o -0.1 / +0.1 para notas de 1.0 a 10.0 (ej: 1.2, 3.5, 9.4)",
    },
  Traduzir: { en: "Translate", es: "Traducir" },
  "Ver original": { en: "See original", es: "Ver original" },
  "Traduzindo...": { en: "Translating...", es: "Traduciendo..." },
  Internacional: { en: "International", es: "Internacional" },
  Local: { en: "Local", es: "Local" },
  Vitória: { en: "Win", es: "Premio" },
  Vitórias: { en: "Wins", es: "Premios" },
  Indicação: { en: "Nomination", es: "Nominación" },
  Indicações: { en: "Nominations", es: "Nominaciones" },
  "Ver todas": { en: "See all", es: "Ver todas" },
  "Site Oficial": { en: "Official Website", es: "Sitio Oficial" },
  Presente: { en: "Present", es: "Presente" },
  "Buscando resultados...": {
    en: "Searching results...",
    es: "Buscando resultados...",
  },
  "Ver todos": { en: "See all", es: "Ver todos" },
  "Ocultar todos": { en: "Hide all", es: "Ocultar todos" },
  "Mostrar premiações": { en: "Show awards", es: "Mostrar premios" },
  "Ouvintes Mensais": { en: "Monthly Listeners", es: "Oyentes Mensuales" },
  "Perfil Verificado": { en: "Verified Profile", es: "Perfil Verificado" },
  SUPERFÃ: { en: "SUPERFAN", es: "SUPERFAN" },
  "Você agora é Superfã!": {
    en: "You are now a Superfan!",
    es: "¡Ahora eres Superfan!",
  },
  "Avaliação publicada": { en: "Review published", es: "Reseña publicada" },
  "Avaliação atualizada": { en: "Review updated", es: "Reseña actualizada" },
  "Avaliação removida": { en: "Review removed", es: "Reseña eliminada" },
  "Adicionado à lista": { en: "Added to list", es: "Añadido a la lista" },
  "Lista criada": { en: "List created", es: "Lista creada" },

  // Toasts curtos das configurações
  "Preferências salvas": { en: "Preferences saved", es: "Preferencias guardadas" },
  "Perfil salvo": { en: "Profile saved", es: "Perfil guardado" },
  "Conta salva": { en: "Account saved", es: "Cuenta guardada" },
  "Privacidade salva": { en: "Privacy saved", es: "Privacidad guardada" },
  "Notificações salvas": { en: "Notifications saved", es: "Notificaciones guardadas" },
  "Senha atualizada": { en: "Password updated", es: "Contraseña actualizada" },
  "Avatar atualizado": { en: "Avatar updated", es: "Avatar actualizado" },
  "Capa atualizada": { en: "Cover updated", es: "Portada actualizada" },
  "2FA ativado": { en: "2FA enabled", es: "2FA activado" },
  "2FA desativado": { en: "2FA disabled", es: "2FA desactivado" },
  "Alerta de login enviado": { en: "Login alert sent", es: "Alerta de acceso enviada" },
  "Google conectado": { en: "Google connected", es: "Google conectado" },
  "Google desvinculado": { en: "Google unlinked", es: "Google desvinculado" },
  "Sessões encerradas": { en: "Sessions signed out", es: "Sesiones cerradas" },
  "Cache limpo": { en: "Cache cleared", es: "Caché limpiada" },
  "Dados exportados": { en: "Data exported", es: "Datos exportados" },
  "JSON exportado": { en: "JSON exported", es: "JSON exportado" },

  // Controle de atividade (Privacidade)
  "Controle de atividade": { en: "Activity status", es: "Control de actividad" },
  "Status de atividade exibido no seu perfil": {
    en: "Activity status shown on your profile",
    es: "Estado de actividad mostrado en tu perfil",
  },
  Online: { en: "Online", es: "En línea" },
  Ausente: { en: "Away", es: "Ausente" },
  Offline: { en: "Offline", es: "Desconectado" },

  // Musicpro & Google Play Billing
  "Assinar Musicpro": { en: "Subscribe to Musicpro", es: "Suscribirse a Musicpro" },
  "Abrindo Google Play...": { en: "Opening Google Play...", es: "Abriendo Google Play..." },
  "Gerenciar assinatura na Google Play": {
    en: "Manage subscription on Google Play",
    es: "Gestionar suscripción en Google Play",
  },
  "Restaurar assinatura": { en: "Restore subscription", es: "Restaurar suscripción" },
  "Atualizar status": { en: "Refresh status", es: "Actualizar estado" },
  "Renovação mensal automática. Cancele quando quiser pela Google Play.": {
    en: "Auto-renews monthly. Cancel anytime on Google Play.",
    es: "Renovación mensual automática. Cancela cuando quieras en Google Play.",
  },
  "Sua assinatura mensal na Google Play está ativa.": {
    en: "Your monthly Google Play subscription is active.",
    es: "Tu suscripción mensual en Google Play está activa.",
  },
  "Pagamento pendente": { en: "Payment pending", es: "Pago pendiente" },
  "Aguardando confirmação da Google Play Store.": {
    en: "Waiting for Google Play Store confirmation.",
    es: "Esperando confirmación de Google Play Store.",
  },
  "Não foi possível assinar": { en: "Could not subscribe", es: "No se pudo suscribir" },
  "Tente novamente pela Google Play Store.": {
    en: "Please try again via Google Play Store.",
    es: "Inténtalo de nuevo en Google Play Store.",
  },
  "Restauração indisponível aqui": {
    en: "Restore unavailable here",
    es: "Restauración no disponible aquí",
  },
  "Instale o aplicativo pela Google Play Store para sincronizar assinaturas.": {
    en: "Install the app from Google Play Store to sync subscriptions.",
    es: "Instala la app desde Google Play Store para sincronizar suscripciones.",
  },
  "Erro ao verificar assinatura": {
    en: "Error checking subscription",
    es: "Error al verificar suscripción",
  },
  "Assinatura Musicpro restaurada!": {
    en: "Musicpro subscription restored!",
    es: "¡Suscripción Musicpro restaurada!",
  },
  "Todos os recursos exclusivos estão liberados.": {
    en: "All exclusive features are unlocked.",
    es: "Todas las funciones exclusivas están desbloqueadas.",
  },
  "Nenhuma assinatura ativa encontrada": {
    en: "No active subscription found",
    es: "No se encontró suscripción activa",
  },
  "Verifique a conta conectada na Google Play Store.": {
    en: "Check the account signed in to Google Play Store.",
    es: "Verifica la cuenta conectada en Google Play Store.",
  },
  "Personalize cores, 20 ícones exclusivos, Music Story 24h em tempo real e desbloqueie limites ilimitados de superfãs e listas.":
    {
      en: "Customize colors, 20 exclusive icons, real-time 24h Music Story, and unlock unlimited superfans and lists.",
      es: "Personaliza colores, 20 íconos exclusivos, Music Story 24h en tiempo real y desbloquea superfans y listas ilimitadas.",
    },
  mês: { en: "mo", es: "mes" },
  "Google Play": { en: "Google Play", es: "Google Play" },

  // Ícones personalizados
  "Personalize o ícone do Musicpostr na tela inicial do aparelho": {
    en: "Customize the Musicpostr icon on your home screen",
    es: "Personaliza el ícono de Musicpostr en tu pantalla de inicio",
  },
  "Ícone do app atualizado": { en: "App icon updated", es: "Ícono de la app actualizado" },
  "A tela inicial será atualizada em instantes": {
    en: "Home screen will update shortly",
    es: "La pantalla de inicio se actualizará en breve",
  },
  "Disponível na tela inicial em builds nativos": {
    en: "Available on home screen in native builds",
    es: "Disponible en la pantalla de inicio en builds nativos",
  },
  "Erro ao alterar ícone": { en: "Error changing icon", es: "Error al cambiar el ícono" },

  // Music Story 24h
  "Tocando no": { en: "Playing on", es: "Sonando en" },
  "Últimas 24h": { en: "Last 24h", es: "Últimas 24h" },
  "Nada tocando no momento": { en: "Nothing playing right now", es: "Nada sonando ahora" },
  "Suas músicas das últimas 24h aparecerão aqui.": {
    en: "Your tracks from the last 24h will appear here.",
    es: "Tus canciones de las últimas 24h aparecerán aquí.",
  },
  "Ativar no MusicPro": { en: "Enable in MusicPro", es: "Activar en MusicPro" },
  "Configurar no MusicPro": { en: "Configure in MusicPro", es: "Configurar en MusicPro" },
  "Carregando histórico de 24h...": {
    en: "Loading 24h history...",
    es: "Cargando historial de 24h...",
  },
  "Excluir Music Story completo?": {
    en: "Delete entire Music Story?",
    es: "¿Eliminar todo el Music Story?",
  },
  "Todas as músicas registradas nas últimas 24 horas serão removidas permanentemente da sua lista.":
    {
      en: "All tracks logged in the last 24 hours will be permanently removed from your list.",
      es: "Todas las canciones registradas en las últimas 24 horas se eliminarán permanentemente.",
    },
  "Excluir tudo": { en: "Delete all", es: "Eliminar todo" },
  "Music Story excluído": { en: "Music Story deleted", es: "Music Story eliminado" },
  "Seu histórico de 24h foi limpo completamente.": {
    en: "Your 24h history has been completely cleared.",
    es: "Tu historial de 24h se limpió por completo.",
  },
  "Faixa removida do Music Story": {
    en: "Track removed from Music Story",
    es: "Canción eliminada del Music Story",
  },
  "Music Story removido": { en: "Music Story removed", es: "Music Story eliminado" },
  "Todas as faixas foram excluídas.": {
    en: "All tracks have been deleted.",
    es: "Todas las canciones fueron eliminadas.",
  },
  "Cover / Terceiros": { en: "Cover / Third-party", es: "Cover / Terceros" },
};

interface PatternRule {
  re: RegExp;
  en: (...args: string[]) => string;
  es: (...args: string[]) => string;
}

const PATTERN_RULES: PatternRule[] = [
  {
    re: /^Usuários \((\d+)\)$/,
    en: (_, n) => `Users (${n})`,
    es: (_, n) => `Usuarios (${n})`,
  },
  {
    re: /^Músicas \((\d+)\)$/,
    en: (_, n) => `Tracks (${n})`,
    es: (_, n) => `Canciones (${n})`,
  },
  {
    re: /^Ver mais usuários \(\+(\d+)\)$/,
    en: (_, n) => `See more users (+${n})`,
    es: (_, n) => `Ver más usuarios (+${n})`,
  },
  {
    re: /^Músicas do Álbum \((\d+)\)$/,
    en: (_, n) => `Album Tracks (${n})`,
    es: (_, n) => `Canciones del Álbum (${n})`,
  },
  {
    re: /^Indicações e Premiações \((\d+)\)$/,
    en: (_, n) => `Awards & Nominations (${n})`,
    es: (_, n) => `Premios y Nominaciones (${n})`,
  },
  {
    re: /^Avaliações \((\d+)\)$/,
    en: (_, n) => `Reviews (${n})`,
    es: (_, n) => `Reseñas (${n})`,
  },
  {
    re: /^Álbuns de Estúdio \((\d+)\)$/,
    en: (_, n) => `Studio Albums (${n})`,
    es: (_, n) => `Álbumes de Estudio (${n})`,
  },
  {
    re: /^EPs e Singles \((\d+)\)$/,
    en: (_, n) => `EPs & Singles (${n})`,
    es: (_, n) => `EPs y Sencillos (${n})`,
  },
  {
    re: /^Ver mais premiações \((\d+) restantes\)$/,
    en: (_, n) => `See more awards (${n} remaining)`,
    es: (_, n) => `Ver más premios (${n} restantes)`,
  },
  {
    re: /^Ver mais \((\d+) de (\d+) restantes\)$/,
    en: (_, a, b) => `See more (${a} of ${b} remaining)`,
    es: (_, a, b) => `Ver más (${a} de ${b} restantes)`,
  },
  {
    re: /^Ver mais \(\+(\d+)\)$/,
    en: (_, n) => `See more (+${n})`,
    es: (_, n) => `Ver más (+${n})`,
  },
  {
    re: /^Comentários \((\d+)\)$/,
    en: (_, n) => `Comments (${n})`,
    es: (_, n) => `Comentarios (${n})`,
  },
  {
    re: /^Solicitações pendentes \((\d+)\)$/,
    en: (_, n) => `Pending requests (${n})`,
    es: (_, n) => `Solicitudes pendientes (${n})`,
  },
  {
    re: /^Lançamentos do Selo \((\d+)\)$/,
    en: (_, n) => `Label Releases (${n})`,
    es: (_, n) => `Lanzamientos del Sello (${n})`,
  },
  {
    re: /^Álbuns nesta Lista \((\d+)\)$/,
    en: (_, n) => `Albums in this List (${n})`,
    es: (_, n) => `Álbumes en esta Lista (${n})`,
  },
  {
    re: /^Opções para @(.+)$/,
    en: (_, u) => `Options for @${u}`,
    es: (_, u) => `Opciones para @${u}`,
  },
  {
    re: /^Opções para (.+)$/,
    en: (_, u) => `Options for ${u}`,
    es: (_, u) => `Opciones para ${u}`,
  },
  {
    re: /^Denunciar @(.+)$/,
    en: (_, u) => `Report @${u}`,
    es: (_, u) => `Denunciar a @${u}`,
  },
  {
    re: /^Enviar link de @(.+)$/,
    en: (_, u) => `Send @${u}'s profile link`,
    es: (_, u) => `Enviar enlace de @${u}`,
  },
  {
    re: /^Seguindo (.+)$/,
    en: (_, name) => `Following ${name}`,
    es: (_, name) => `Siguiendo a ${name}`,
  },
  {
    re: /^Seguir (.+)$/,
    en: (_, name) => `Follow ${name}`,
    es: (_, name) => `Seguir a ${name}`,
  },
  {
    re: /^Filtrar artistas em (.+)\.\.\.$/,
    en: (_, name) => `Filter artists at ${name}...`,
    es: (_, name) => `Filtrar artistas en ${name}...`,
  },
  {
    re: /^Tempo ativo hoje: (\d+) min$/,
    en: (_, m) => `Active time today: ${m} min`,
    es: (_, m) => `Tiempo activo hoy: ${m} min`,
  },
  {
    re: /^Alertas de login enviados para (.+)\.$/,
    en: (_, mail) => `Login alerts sent to ${mail}.`,
    es: (_, mail) => `Alertas de acceso enviadas a ${mail}.`,
  },
  {
    re: /^Alerta de atividade de login registrado para (.+)!$/,
    en: (_, mail) => `Login activity alert logged for ${mail}!`,
    es: (_, mail) => `¡Alerta de actividad de acceso registrada para ${mail}!`,
  },
  {
    re: /^Ativo via código de verificação no e-mail \((.+)\)\.$/,
    en: (_, mail) => `Active via email verification code (${mail}).`,
    es: (_, mail) => `Activo vía código de verificación por correo (${mail}).`,
  },
  {
    re: /^Enviamos um código de 6 dígitos para (.+)\. Digite-o abaixo para continuar:$/,
    en: (_, mail) =>
      `We sent a 6-digit code to ${mail}. Enter it below to continue:`,
    es: (_, mail) =>
      `Enviamos un código de 6 dígitos a ${mail}. Ingrésalo abajo para continuar:`,
  },
  {
    re: /^Enviamos um código de verificação de 6 dígitos para o seu e-mail cadastrado \((.+)\)\. Digite-o abaixo para ativar a autenticação em dois fatores:$/,
    en: (_, mail) =>
      `We sent a 6-digit verification code to your registered email (${mail}). Enter it below to enable two-factor authentication:`,
    es: (_, mail) =>
      `Enviamos un código de verificación de 6 dígitos a tu correo registrado (${mail}). Ingrésalo abajo para activar 2FA:`,
  },
  {
    re: /^Enviamos um link e código de redefinição para (.+)\. Verifique sua caixa de entrada e spam\.$/,
    en: (_, mail) =>
      `We sent a reset link and code to ${mail}. Check your inbox and spam folder.`,
    es: (_, mail) =>
      `Enviamos un enlace y código de restablecimiento a ${mail}. Revisa tu bandeja de entrada y spam.`,
  },
  {
    re: /^Enviamos um código de acesso único para (.+)\. Digite o código abaixo para entrar\.$/,
    en: (_, mail) =>
      `We sent a one-time access code to ${mail}. Enter the code below to sign in.`,
    es: (_, mail) =>
      `Enviamos un código de acceso único a ${mail}. Ingresa el código abajo para entrar.`,
  },
  {
    re: /^Cache limpo \((\d+) itens temporários e cache de imagens removidos\)\.$/,
    en: (_, n) =>
      `Cache cleared (${n} temporary items and image cache removed).`,
    es: (_, n) =>
      `Caché limpiada (${n} elementos temporales y caché de imágenes eliminados).`,
  },
  {
    re: /^(.+) adicionado à lista de bloqueios\.$/,
    en: (_, tag) => `${tag} added to blocked list.`,
    es: (_, tag) => `${tag} añadido a la lista de bloqueados.`,
  },
  {
    re: /^(.+) silenciado no seu feed\.$/,
    en: (_, tag) => `${tag} muted from your feed.`,
    es: (_, tag) => `${tag} silenciado en tu feed.`,
  },
  {
    re: /^Termo "(.+)" adicionado aos filtros\.$/,
    en: (_, w) => `Term "${w}" added to filters.`,
    es: (_, w) => `Término "${w}" añadido a los filtros.`,
  },
  {
    re: /^Baseada em (\d+) avaliações? da comunidade$/,
    en: (_, n) => `Based on ${n} community ${n === "1" ? "review" : "reviews"}`,
    es: (_, n) =>
      `Basada en ${n} ${n === "1" ? "reseña" : "reseñas"} de la comunidad`,
  },
  {
    re: /^(\d+) avaliações publicadas$/,
    en: (_, n) => `${n} published reviews`,
    es: (_, n) => `${n} reseñas publicadas`,
  },
  {
    re: /^(\d+) álbuns$/,
    en: (_, n) => `${n} albums`,
    es: (_, n) => `${n} álbumes`,
  },
  {
    re: /^(.+) fãs$/,
    en: (_, n) => `${n} fans`,
    es: (_, n) => `${n} fans`,
  },
  {
    re: /^Adicionado à lista "(.+)"!$/,
    en: (_, title) => `Added to "${title}"!`,
    es: (_, title) => `¡Añadido a "${title}"!`,
  },
  {
    re: /^@(.+) ainda não adicionou amigos$/,
    en: (_, u) => `@${u} hasn't added any friends yet`,
    es: (_, u) => `@${u} aún no ha añadido amigos`,
  },
  {
    re: /^(.+) · Álbum$/,
    en: (_, artist) => `${artist} · Album`,
    es: (_, artist) => `${artist} · Álbum`,
  },
  {
    re: /^Deseja cancelar a solicitação de amizade enviada para @(.+)\?$/,
    en: (_, u) => `Do you want to cancel the friend request sent to @${u}?`,
    es: (_, u) => `¿Deseas cancelar la solicitud de amistad enviada a @${u}?`,
  },
  {
    re: /^Tem certeza que deseja excluir sua avaliação de "(.+)"\? Ela também será removida da timeline\.$/,
    en: (_, title) =>
      `Are you sure you want to delete your review of "${title}"? It will also be removed from the timeline.`,
    es: (_, title) =>
      `¿Seguro que deseas eliminar tu reseña de "${title}"? También se eliminará de la timeline.`,
  },
  {
    re: /^Tem certeza que deseja excluir a lista "(.+)"\? Todos os álbuns salvos nela serão removidos desta coletânea\.$/,
    en: (_, title) =>
      `Are you sure you want to delete the list "${title}"? All saved albums will be removed from this collection.`,
    es: (_, title) =>
      `¿Seguro que deseas eliminar la lista "${title}"? Todos los álbumes guardados se quitarán de esta colección.`,
  },
  {
    re: /^Ao bloquear @(.+), a amizade será removida e suas avaliações ficarão ocultas\.$/,
    en: (_, u) =>
      `By blocking @${u}, your friendship will be removed and their reviews will be hidden.`,
    es: (_, u) =>
      `Al bloquear a @${u}, se eliminará la amistad y sus reseñas quedarán ocultas.`,
  },
  {
    re: /^Ao bloquear @(.+), vocês deixarão de ser amigos.+$/,
    en: (_, u) =>
      `By blocking @${u}, you will no longer be friends and their reviews and activities will be hidden.`,
    es: (_, u) =>
      `Al bloquear a @${u}, dejarán de ser amigos y sus reseñas y actividades quedarán ocultas.`,
  },
  {
    re: /^As publicações de @(.+) foram ocultadas.+$/,
    en: (_, u) =>
      `Posts from @${u} have been hidden from your feed and appear in Settings → Muted Accounts.`,
    es: (_, u) =>
      `Las publicaciones de @${u} se ocultaron de tu feed y aparecen en Configuración → Cuentas Silenciadas.`,
  },
  {
    re: /^As publicações de @(.+) voltarão a aparecer normalmente no seu feed\.$/,
    en: (_, u) => `Posts from @${u} will appear normally in your feed again.`,
    es: (_, u) =>
      `Las publicaciones de @${u} volverán a aparecer normalmente en tu feed.`,
  },
  {
    re: /^Erro ao entrar: (.+)$/,
    en: (_, msg) => `Sign in error: ${msg}`,
    es: (_, msg) => `Error al entrar: ${msg}`,
  },
  {
    re: /^Erro ao cadastrar: (.+)$/,
    en: (_, msg) => `Sign up error: ${msg}`,
    es: (_, msg) => `Error al registrarse: ${msg}`,
  },
  {
    re: /^Não foi possível atualizar a senha: (.+)$/,
    en: (_, msg) => `Could not update password: ${msg}`,
    es: (_, msg) => `No se pudo actualizar la contraseña: ${msg}`,
  },
  {
    re: /^Não foi possível encerrar outras sessões: (.+)$/,
    en: (_, msg) => `Could not sign out other sessions: ${msg}`,
    es: (_, msg) => `No se pudieron cerrar otras sesiones: ${msg}`,
  },
  {
    re: /^Cache limpo \((\d+)\)$/,
    en: (_, n) => `Cache cleared (${n})`,
    es: (_, n) => `Caché limpiada (${n})`,
  },
  {
    re: /^(@[^\s]+) bloqueado$/,
    en: (_, u) => `${u} blocked`,
    es: (_, u) => `${u} bloqueado`,
  },
  {
    re: /^(@[^\s]+) silenciado$/,
    en: (_, u) => `${u} muted`,
    es: (_, u) => `${u} silenciado`,
  },
  {
    re: /^Filtro "(.+)" salvo$/,
    en: (_, term) => `Filter "${term}" saved`,
    es: (_, term) => `Filtro "${term}" guardado`,
  },
];

/**
 * Traduz qualquer string de UI (exata ou template dinâmico) de PT-BR para o idioma escolhido.
 */
export function translatePhrase(
  text: string | null | undefined,
  language: AppLanguageOption,
): string {
  if (!text) return "";
  if (language === "pt-BR") return text;

  const trimmed = text.trim();
  if (!trimmed) return text;

  const exact = PHRASE_MAP[trimmed];
  if (exact) {
    return language === "en-US" ? exact.en : exact.es;
  }

  for (const rule of PATTERN_RULES) {
    const match = trimmed.match(rule.re);
    if (match) {
      return language === "en-US" ? rule.en(...match) : rule.es(...match);
    }
  }

  return text;
}
