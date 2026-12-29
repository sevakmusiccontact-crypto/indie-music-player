// English keys also serve as the fallback text.
const translations = new Map([
  ['New releases','Новые релизы','Nouveautés','Nuevos lanzamientos'],
  ['Back','Назад','Retour','Atrás'],
  ['Home','Главная','Accueil','Inicio'],
  ['Search','Поиск','Rechercher','Buscar'],
  ['Library','Библиотека','Bibliothèque','Biblioteca'],
  ['Your library','Ваша библиотека','Votre bibliothèque','Tu biblioteca'],
  ['Favorites','Избранное','Favoris','Favoritos'],
  ['Artists','Артисты','Artistes','Artistas'],
  ['Edit photo','Изменить фото','Modifier la photo','Editar foto'],
  ['Profile photo','Фотография профиля','Photo de profil','Foto de perfil'],
  ['Choose photo','Выбрать фото','Choisir une photo','Elegir foto'],
  ['Zoom','Масштаб','Zoom','Zoom'],
  ['Horizontal position','Положение по горизонтали','Position horizontale','Posición horizontal'],
  ['Vertical position','Положение по вертикали','Position verticale','Posición vertical'],
  ['Save photo','Сохранить фото','Enregistrer la photo','Guardar foto'],
  ['Remove photo','Удалить фото','Supprimer la photo','Eliminar foto'],
  ['Photo saved, but it could not be displayed. Refresh the profile.','Фото сохранено, но не отобразилось. Обновите профиль.','La photo a été enregistrée, mais ne peut pas être affichée. Actualisez le profil.','La foto se guardó, pero no se pudo mostrar. Actualiza el perfil.'],
  ['Photo saved.','Фото сохранено.','Photo enregistrée.','Foto guardada.'],
  ['Photo removed.','Фото удалено.','Photo supprimée.','Foto eliminada.'],
  ['Could not update your photo. Please try again.','Не удалось обновить фото. Попробуйте ещё раз.','Impossible de modifier la photo. Réessayez.','No se pudo actualizar la foto. Inténtalo de nuevo.'],
  ['Unsupported photo format.','Неподдерживаемый формат фото.','Format de photo non pris en charge.','Formato de foto no compatible.'],
  ['Choose a photo up to 15 MB.','Выберите фото размером до 15 МБ.','Choisissez une photo de 15 Mo maximum.','Elige una foto de hasta 15 MB.'],
  ['Could not read this photo.','Не удалось прочитать фото.','Impossible de lire cette photo.','No se pudo leer esta foto.'],
  ['This photo is too large to process.','Разрешение фотографии слишком велико.','La résolution de cette photo est trop élevée.','La resolución de esta foto es demasiado alta.'],
  ['Edit profile','Редактировать профиль','Modifier le profil','Editar perfil'],
  ['INDIE MUSIC MEMBER','УЧАСТНИК INDIE MUSIC','MEMBRE INDIE MUSIC','MIEMBRO DE INDIE MUSIC'],
  ['My music','Моя музыка','Ma musique','Mi música'],
  ['My playlists','Мои плейлисты','Mes playlists','Mis listas'],
  ['Listening history','История прослушивания','Historique d’écoute','Historial de escucha'],
  ['My following','Мои подписки','Mes abonnements','Mis seguidos'],
  ['Account security','Безопасность аккаунта','Sécurité du compte','Seguridad de la cuenta'],
  ['Beta feedback','Отзыв о бета-версии','Avis sur la bêta','Comentarios sobre la beta'],
  ['Reports and support','Жалобы и обращения','Signalements et assistance','Denuncias y soporte'],
  ['Account settings','Настройки аккаунта','Paramètres du compte','Ajustes de cuenta'],
  ['Personal details','Личные данные','Données personnelles','Datos personales'],
  ['Password and security','Пароль и безопасность','Mot de passe et sécurité','Contraseña y seguridad'],
  ['Notifications','Уведомления','Notifications','Notificaciones'],
  ['App language','Язык приложения','Langue de l’application','Idioma de la aplicación'],
  ['Playback settings','Настройки воспроизведения','Paramètres de lecture','Ajustes de reproducción'],
  ['Help and support','Помощь и поддержка','Aide et assistance','Ayuda y soporte'],
  ['Save profile','Сохранить профиль','Enregistrer le profil','Guardar perfil'],
  ['Cancel','Отмена','Annuler','Cancelar'],
  ['Profile saved.','Профиль сохранён.','Profil enregistré.','Perfil guardado.'],
  ['Could not save the profile. Please try again.','Не удалось сохранить профиль. Попробуйте ещё раз.','Impossible d’enregistrer le profil. Réessayez.','No se pudo guardar el perfil. Inténtalo de nuevo.'],
  ['Profile','Профиль','Profil','Perfil'],
  ['Music','Музыка','Musique','Música'],
  ['Language','Язык','Langue','Idioma'],
  ['Navigation','Навигация','Navigation','Navegación'],
  ['Search music','Поиск музыки','Rechercher de la musique','Buscar música'],
  ['Search tracks, artists, albums...','Поиск треков, артистов, альбомов…','Rechercher des titres, artistes, albums…','Buscar canciones, artistas, álbumes…'],
  ['Discover New Music','Откройте новую музыку','Découvrez de nouvelles musiques','Descubre nueva música'],
  ['Independent music from around the world.','Независимая музыка со всего мира.','De la musique indépendante du monde entier.','Música independiente de todo el mundo.'],
  ['Listen','Слушать','Écouter','Escuchar'],
  ['Indie Hits','Инди-хиты','Hits indé','Éxitos indie'],
  ['New Releases','Новые релизы','Nouveautés','Nuevos lanzamientos'],
  ['Love Mood','Любовное настроение','Ambiance romantique','Ambiente romántico'],
  ['Chill Vibes','Спокойное настроение','Ambiance détente','Ambiente relajado'],
  ['Night Drive','Ночная поездка','Trajet de nuit','Viaje nocturno'],
  ['Deep Feelings','Глубокие чувства','Émotions profondes','Sentimientos profundos'],
  ['Morning Vibes','Утреннее настроение','Ambiance du matin','Ambiente matutino'],
  ['All playlists','Все подборки','Toutes les playlists','Todas las listas'],
  ['Back to playlists','К подборкам','Retour aux playlists','Volver a las listas'],
  ['There are no tracks in this playlist yet.','В этой подборке пока нет треков.','Cette playlist ne contient encore aucun titre.','Esta lista aún no tiene canciones.'],
  ['Explore genres','Музыкальные жанры','Explorer les genres','Explorar géneros'],
  ['All genres','Все жанры','Tous les genres','Todos los géneros'],
  ['Back to home','На главную','Retour à l’accueil','Volver al inicio'],
  ['Music by genre is coming soon.','Подборки по жанрам появятся скоро.','Les sélections par genre arrivent bientôt.','Pronto habrá selecciones por género.'],
  ['Featured music','Трек дня','Titre à découvrir','Tema destacado'],
  ['Featured artist','Артист дня','Artiste à découvrir','Artista destacado'],
  ['Independent artist','Независимый артист','Artiste indépendant','Artista independiente'],
  ['SEVAK · Single','SEVAK · Сингл','SEVAK · Single','SEVAK · Sencillo'],
  ['Play Айда','Слушать «Айда»','Écouter « Айда »','Escuchar «Айда»'],
  ['Find tracks and artists on INDIE MUSIC.','Найдите треки и артистов в INDIE MUSIC.','Trouvez des titres et artistes sur INDIE MUSIC.','Encuentra canciones y artistas en INDIE MUSIC.'],
  ['Start typing in the search bar to find music.','Начните вводить название или имя артиста.','Saisissez un titre ou le nom d’un artiste.','Escribe un título o el nombre de un artista.'],
  ['No matches yet. More music and artists will appear as the library grows.','Совпадений нет.','Aucun résultat.','No hay resultados.'],
  ['Your saved music in one place.','Вся сохранённая музыка в одном месте.','Vos titres enregistrés au même endroit.','Tu música guardada en un solo lugar.'],
  ['Your liked tracks will appear here. Tap the ♡ button in the player to save a track.','Нажмите ♡ в плеере, чтобы сохранить трек.','Touchez ♡ dans le lecteur pour enregistrer un titre.','Pulsa ♡ en el reproductor para guardar una canción.'],
  ['Meet the creators behind the music.','Знакомьтесь с создателями музыки.','Rencontrez les créateurs de musique.','Conoce a quienes crean la música.'],
  ['Independent artist · 1 featured track','Независимый артист · 1 трек','Artiste indépendant · 1 titre','Artista independiente · 1 canción'],
  ['More artist profiles are coming soon.','Скоро появятся новые профили артистов.','D’autres profils arrivent bientôt.','Pronto habrá más perfiles de artistas.'],
  ['This section is coming soon.','Этот раздел скоро откроется.','Cette section ouvrira bientôt.','Esta sección estará disponible pronto.'],
  ['Coming soon','Скоро','Bientôt','Próximamente'],
  ['YOUR PERSONAL MUSIC STREAM','ВАШ МУЗЫКАЛЬНЫЙ ПОТОК','VOTRE FLUX MUSICAL','TU FLUJO MUSICAL'],
  ['Let the music find you.','Пусть музыка найдёт вас.','Laissez la musique vous trouver.','Deja que la música te encuentre.'],
  ['Listen to new releases in INDIE FLOW.','Слушайте новые релизы в INDIE FLOW.','Écoutez les nouveautés dans INDIE FLOW.','Escucha nuevos lanzamientos en INDIE FLOW.'],
  ['Start my Flow','Запустить Flow','Lancer Flow','Iniciar Flow'],
  ['Pause Flow','Приостановить Flow','Mettre Flow en pause','Pausar Flow'],
  ['Choose your starting vibe','Выберите настроение','Choisissez votre ambiance','Elige tu ambiente'],
  ['For You','Для вас','Pour vous','Para ti'],
  ['Chill','Спокойное','Détente','Relajado'],
  ['Energy','Энергия','Énergie','Energía'],
  ['Discover','Открытия','Découverte','Descubrir'],
  ['Playing in your Flow','В вашем Flow','Dans votre Flow','En tu Flow'],
  ['Available now','Доступно сейчас','Disponible','Disponible'],
  ['SEVAK · First track in INDIE FLOW','SEVAK · Первый трек INDIE FLOW','SEVAK · Premier titre INDIE FLOW','SEVAK · Primer tema de INDIE FLOW'],
  ['Personal recommendations are coming soon.','Персональные рекомендации появятся скоро.','Les recommandations personnalisées arrivent bientôt.','Las recomendaciones personalizadas llegarán pronto.'],
  ['Starting vibe','Настроение','Ambiance','Ambiente'],
  ['INDIE FLOW started · SEVAK — Айда','INDIE FLOW запущен · SEVAK — Айда','INDIE FLOW lancé · SEVAK — Айда','INDIE FLOW iniciado · SEVAK — Айда'],
  ['INDIE FLOW paused','INDIE FLOW приостановлен','INDIE FLOW en pause','INDIE FLOW en pausa'],
  ['Audio could not start. Check that aida.mp3 is in this folder.','Не удалось запустить аудио.','Impossible de lancer la lecture.','No se pudo iniciar la reproducción.'],
  ['Play','Воспроизвести','Lire','Reproducir'],
  ['Pause','Пауза','Pause','Pausa'],
  ['Add to liked tracks','В избранное','Ajouter aux favoris','Añadir a favoritos'],
  ['Like','В избранное','Ajouter aux favoris','Añadir a favoritos'],
  ['Previous track','Предыдущий трек','Titre précédent','Pista anterior'],
  ['Close player','Закрыть плеер','Fermer le lecteur','Cerrar reproductor'],
  ['Next track','Следующий трек','Titre suivant','Pista siguiente'],
  ['Repeat','Повтор','Répéter','Repetir'],
  ['Track progress','Позиция в треке','Progression du titre','Progreso de reproducción'],
  ['Volume','Громкость','Volume','Volumen'],
  ['Repeat is on','Повтор включён','Répétition activée','Repetición activada'],
  ['Repeat is off','Повтор отключён','Répétition désactivée','Repetición desactivada'],
  ['Added to your library','Добавлено в библиотеку','Ajouté à la bibliothèque','Añadido a tu biblioteca'],
  ['Removed from your library','Удалено из библиотеки','Retiré de la bibliothèque','Eliminado de tu biblioteca'],
  ['Log in','Войти','Connexion','Iniciar sesión'],
  ['Account','Аккаунт','Compte','Cuenta'],
  ['Close','Закрыть','Fermer','Cerrar'],
  ['Display name','Отображаемое имя','Nom affiché','Nombre visible'],
  ['Email','Электронная почта','Adresse e-mail','Correo electrónico'],
  ['Password','Пароль','Mot de passe','Contraseña'],
  ['Log out','Выйти','Déconnexion','Cerrar sesión'],
  ['Create account','Создать аккаунт','Créer un compte','Crear cuenta'],
  ['Forgot password?','Забыли пароль?','Mot de passe oublié ?','¿Olvidaste la contraseña?'],
  ['Welcome back','С возвращением','Bon retour','Te damos la bienvenida'],
  ['Create your account','Создайте аккаунт','Créez votre compte','Crea tu cuenta'],
  ['Reset password','Восстановление пароля','Réinitialiser le mot de passe','Restablecer contraseña'],
  ['Choose a new password','Выберите новый пароль','Choisissez un nouveau mot de passe','Elige una contraseña nueva'],
  ['Your account','Ваш аккаунт','Votre compte','Tu cuenta'],
  ['Sign up','Зарегистрироваться','S’inscrire','Registrarse'],
  ['Send reset link','Отправить ссылку','Envoyer le lien','Enviar enlace'],
  ['Save new password','Сохранить новый пароль','Enregistrer le mot de passe','Guardar contraseña'],
  ['Loading profile…','Загрузка профиля…','Chargement du profil…','Cargando el perfil…'],
  ['Profile could not be loaded. Please try again later.','Не удалось загрузить профиль. Попробуйте позже.','Impossible de charger le profil. Réessayez plus tard.','No se pudo cargar el perfil. Inténtalo más tarde.'],
  ['Profile could not be loaded.','Не удалось загрузить профиль.','Impossible de charger le profil.','No se pudo cargar el perfil.'],
  ['Connection unavailable. Check your internet connection.','Нет подключения. Проверьте интернет.','Connexion indisponible. Vérifiez le réseau.','Sin conexión. Comprueba la red.'],
  ['Connection unavailable.','Нет подключения.','Connexion indisponible.','Sin conexión.'],
  ['Enter your display name.','Введите отображаемое имя.','Saisissez votre nom affiché.','Escribe tu nombre visible.'],
  ['Use at least 8 characters, uppercase and lowercase letters, a number and a symbol.','Используйте от 8 символов, строчные и заглавные буквы, цифру и спецсимвол.','Utilisez au moins 8 caractères, des majuscules et minuscules, un chiffre et un symbole.','Usa al menos 8 caracteres, mayúsculas y minúsculas, un número y un símbolo.'],
  ['Please wait…','Подождите…','Veuillez patienter…','Espera un momento…'],
  ['If an account exists, check your email for a reset link.','Если аккаунт существует, ссылка придёт на почту.','Si le compte existe, vous recevrez un lien par e-mail.','Si la cuenta existe, recibirás un enlace por correo.'],
  ['Check your email for a confirmation link. Then log in.','Подтвердите почту по ссылке, затем войдите.','Confirmez votre e-mail, puis connectez-vous.','Confirma tu correo y después inicia sesión.'],
  ['Password updated.','Пароль обновлён.','Mot de passe mis à jour.','Contraseña actualizada.'],
  ['Request failed. Please try again.','Не удалось выполнить запрос. Попробуйте снова.','La demande a échoué. Réessayez.','La solicitud falló. Inténtalo de nuevo.'],
  ['Change password','Изменить пароль','Changer le mot de passe','Cambiar la contraseña'],
  ['Email links are not enabled for this preview.','Ссылки из писем пока недоступны в этом предпросмотре.','Les liens par e-mail ne sont pas encore activés dans cet aperçu.','Los enlaces de correo aún no están habilitados en esta vista previa.'],
  ['Current password','Текущий пароль','Mot de passe actuel','Contraseña actual'],
  ['Account access requires HTTPS or localhost.','Для входа откройте сайт по HTTPS или используйте localhost.','Accédez à votre compte via HTTPS ou localhost.','Accede a tu cuenta mediante HTTPS o localhost.'],
  ['Too many email requests. Please wait and try again.','Слишком много запросов на отправку письма. Подождите и попробуйте ещё раз.','Trop de demandes d’e-mail. Patientez puis réessayez.','Demasiadas solicitudes de correo. Espera y vuelve a intentarlo.'],
  ['Too many requests. Please wait and try again.','Слишком много запросов. Подождите и попробуйте ещё раз.','Trop de demandes. Patientez puis réessayez.','Demasiadas solicitudes. Espera y vuelve a intentarlo.'],
  ['Email delivery is unavailable. Please contact support.','Отправка писем недоступна. Обратитесь в поддержку.','L’envoi d’e-mails est indisponible. Contactez l’assistance.','El envío de correo no está disponible. Contacta con soporte.'],
  ['Choose a password different from the current one.','Выберите пароль, который отличается от текущего.','Choisissez un mot de passe différent de l’actuel.','Elige una contraseña distinta de la actual.'],
  ['For security, sign in again or use password recovery.','Для безопасности войдите заново или воспользуйтесь восстановлением пароля.','Pour votre sécurité, reconnectez-vous ou réinitialisez votre mot de passe.','Por seguridad, inicia sesión de nuevo o restablece tu contraseña.'],
  ['This link has expired. Request a new password reset link.','Срок действия ссылки истёк. Запросите новую ссылку восстановления.','Ce lien a expiré. Demandez un nouveau lien.','Este enlace ha caducado. Solicita otro enlace.'],
  ['Invalid login credentials','Неверная почта или пароль.','Adresse ou mot de passe incorrect.','Correo o contraseña incorrectos.'],
  ['Email not confirmed','Электронная почта не подтверждена.','Adresse e-mail non confirmée.','Correo sin confirmar.'],
  ['You are logged out.','Вы вышли из аккаунта.','Vous êtes déconnecté.','Has cerrado sesión.'],
  ['Could not log out.','Не удалось выйти.','Impossible de se déconnecter.','No se pudo cerrar sesión.'],
  ['A space for independent music.','Пространство независимой музыки.','Un espace pour la musique indépendante.','Un espacio para la música independiente.'],
  ['Discover. Listen. Support artists.','Открывайте музыку и поддерживайте артистов.','Découvrez, écoutez et soutenez les artistes.','Descubre, escucha y apoya a los artistas.'],
].map(([key, ...values]) => [key, values]));

const languageControl = document.querySelector('#language');
const supportedLanguages = ['en', 'ru', 'fr', 'es'];
let language = 'en';
try {
  const preference = localStorage.getItem('indie-language');
  if (supportedLanguages.includes(preference)) language = preference;
} catch {}
const t = value => translations.get(value)?.[supportedLanguages.indexOf(language) - 1] || value;
const textKeys = new WeakMap();

function localize(root = document.body) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest('script, style, option, [data-dynamic]')) continue;
    const key = textKeys.get(node) || node.textContent.trim();
    if (translations.has(key)) {
      textKeys.set(node, key);
      const whitespace = node.textContent.match(/^(\s*).*?(\s*)$/s);
      node.textContent = whitespace[1] + t(key) + whitespace[2];
    }
  }
  root.querySelectorAll('[data-label]').forEach(element => element.setAttribute('aria-label', t(element.dataset.label)));
  const search = document.querySelector('#searchInput');
  search.placeholder = t('Search tracks, artists, albums...');
}

function setLanguage() {
  document.documentElement.lang = language;
  languageControl.value = language;
  localize();
}
setLanguage();
languageControl.addEventListener('change', () => {
  language = languageControl.value;
  try { localStorage.setItem('indie-language', language); } catch {}
  setLanguage();
  document.dispatchEvent(new Event('indie-language'));
});

function connectTelegram(webApp) {
  if (!webApp?.initData) return;
  document.documentElement.classList.add('telegram');
  const inset = () => {
    const viewport = document.documentElement;
    for (const edge of ['top', 'right', 'bottom', 'left']) {
      const safe = Number(webApp.safeAreaInset?.[edge]) || 0;
      const content = Number(webApp.contentSafeAreaInset?.[edge]) || 0;
      viewport.style.setProperty('--safe-' + edge,
        'max(env(safe-area-inset-' + edge + ', 0px), ' + Math.max(0, safe + content) + 'px)');
    }
  };
  inset();
  webApp.ready?.();
  webApp.expand?.();
  webApp.onEvent?.('safeAreaChanged', inset);
  webApp.onEvent?.('contentSafeAreaChanged', inset);
}
if (window.Telegram?.WebApp) {
  connectTelegram(window.Telegram.WebApp);
} else if (/[#&?]tgWebApp(?:Data|Version|Platform)=/.test(location.hash + location.search)) {
  const sdk = document.createElement('script');
  sdk.src = 'https://telegram.org/js/telegram-web-app.js';
  sdk.addEventListener('load', () => connectTelegram(window.Telegram?.WebApp));
  document.head.append(sdk);
}

// Reserve the measured dock height, including the mobile navigation and safe area.
const dock = document.querySelector('.bottom-player');
const dockNavigation = document.querySelector('.sidebar');
function syncDockVisibility(){
  const inline=document.querySelector('.flow-controls');
  const hasSource=document.getElementById('audio').hasAttribute('src');
  const inFlow=document.body.classList.contains('flow-open');
  const inRadio=document.getElementById('radio').classList.contains('active');
  const radioPanel=document.querySelector('.radio-controls');
  radioPanel.hidden=!inRadio||!hasSource||!document.body.classList.contains('radio-playing');
  dock.hidden=inFlow||inRadio||!hasSource;
  inline.hidden=!inFlow||!hasSource;
  document.querySelector('.flow-preview').hidden=hasSource;
}
function updateDockClearance() {
  const mobile=window.matchMedia('(max-width:760px)').matches;
  const height=dock.hidden||document.body.classList.contains('flow-open')?(mobile?dockNavigation.getBoundingClientRect().height:0):
    Math.ceil(window.innerHeight - dock.getBoundingClientRect().top);
  document.documentElement.style.setProperty('--dock-clearance', Math.max(0, height) + 'px');
}
const dockObserver = new ResizeObserver(updateDockClearance);
dockObserver.observe(dock);
dockObserver.observe(dockNavigation);
window.addEventListener('resize', updateDockClearance);
window.visualViewport?.addEventListener('resize', updateDockClearance);
updateDockClearance();
