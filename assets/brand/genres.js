// Stable slugs can be mapped to database IDs when the catalog is connected.
// A subgenre can reference an approved parent slug without changing either label.
export const genres = [
  ['pop', 'Pop', 'Поп', 'Pop', 'Pop', '58% 23%'],
  ['hip-hop-rap', 'Hip-Hop / Rap', 'Хип-хоп / Рэп', 'Hip-hop / Rap', 'Hip-hop / Rap', '68% 30%'],
  ['rock', 'Rock', 'Рок', 'Rock', 'Rock', '56% 19%'],
  ['electronic', 'Electronic', 'Электроника', 'Électronique', 'Electrónica', '63% 12%'],
  ['rnb-soul', 'R&B / Soul', 'R&B / Соул', 'R&B / Soul', 'R&B / Soul', '52% 13%'],
  ['jazz', 'Jazz', 'Джаз', 'Jazz', 'Jazz', '47% 13%'],
  ['acoustic', 'Acoustic', 'Акустика', 'Acoustique', 'Acústica', '45% 12%'],
  ['classical', 'Classical', 'Классическая музыка', 'Musique classique', 'Música clásica', '49% 10%'],
  ['blues', 'Blues', 'Блюз', 'Blues', 'Blues', '49% 12%'],
  ['dance-edm', 'Dance / EDM', 'Танцевальная музыка / EDM', 'Dance / EDM', 'Música de baile / EDM', '39% 65%'],
  ['house', 'House', 'Хаус', 'House', 'House', '52% 24%'],
  ['techno', 'Techno', 'Техно', 'Techno', 'Techno', '55% 60%'],
  ['deep-house', 'Deep House', 'Дип-хаус', 'Deep house', 'Deep house', '36% 24%'],
  ['indie-alternative', 'Indie / Alternative', 'Инди / Альтернатива', 'Indé / Alternatif', 'Indie / Alternativa', '46% 21%'],
  ['folk', 'Folk', 'Фолк', 'Folk', 'Folk', '49% 26%'],
  ['country', 'Country', 'Кантри', 'Country', 'Country', '48% 22%'],
  ['reggae', 'Reggae', 'Регги', 'Reggae', 'Reggae', '53% 16%'],
  ['latin', 'Latin', 'Латиноамериканская музыка', 'Musique latine', 'Música latina', '49% 23%'],
  ['afrobeats', 'Afrobeats', 'Афробитс', 'Afrobeats', 'Afrobeats', '48% 20%'],
  ['metal', 'Metal', 'Метал', 'Metal', 'Metal', '48% 17%'],
  ['ambient', 'Ambient', 'Эмбиент', 'Ambient', 'Ambient', '34% 28%'],
  ['lofi', 'Lo-Fi', 'Лоу-фай', 'Lo-fi', 'Lo-fi', '40% 34%'],
  ['soundtrack', 'Soundtrack', 'Саундтреки', 'Bandes originales', 'Bandas sonoras', '42% 47%'],
  ['world-music', 'World Music', 'Музыка мира', 'Musiques du monde', 'Músicas del mundo', '52% 38%'],
].map(([slug, en, ru, fr, es, photoPosition, parentSlug = null]) => ({
  slug, labels: { en, ru, fr, es }, parentSlug, photoPosition,
  photo: 'assets/brand/photography/genre-' + (slug === 'hip-hop-rap' ? 'hip-hop' : slug) + '.webp',
}));

const featuredSlugs = ['pop', 'hip-hop-rap', 'rock', 'electronic'];
const genresBySlug = new Map(genres.map(genre => [genre.slug, genre]));

const lists = [
  [document.getElementById('featuredGenres'), featuredSlugs.map(slug => genresBySlug.get(slug))],
  [document.getElementById('allGenres'), genres],
];
const captions = [];

for (const [list, entries] of lists) {
  for (const { slug, labels, photo, photoPosition } of entries) {
    const item = document.createElement('li');
    item.className = 'genre';
    item.dataset.genre = slug;

    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.style.objectPosition = photoPosition;
    image.src = photo;

    const caption = document.createElement('span');
    caption.className = 'genre-name';
    captions.push({ caption, labels, slug });
    const action=document.createElement('button');
    action.type='button';
    action.className='catalog-genre-action';
    action.onclick=()=>window.indieOpenGenre(slug);
    item.append(image, caption, action);
    list.append(item);
  }
}

const compactNames={
  ru:{classical:'Классика','dance-edm':'Дэнс / EDM','indie-alternative':'Инди / Альт.',latin:'Латина'},
  fr:{soundtrack:'B. O.'},
  es:{'indie-alternative':'Indie / Alt.'}
};
const compact=matchMedia('(max-width: 760px)');
function localizeGenres() {
  const language = document.documentElement.lang;
  for (const { caption, labels, slug } of captions) {
    const full=labels[language] ?? labels.en;
    caption.textContent=compact.matches&&caption.closest('#allGenres')?compactNames[language]?.[slug]||full:full;
    caption.nextElementSibling.setAttribute('aria-label',full);
  }
}

window.indieGenreLabel=slug=>genresBySlug.get(slug)?.labels[document.documentElement.lang]??genresBySlug.get(slug)?.labels.en;
localizeGenres();
document.addEventListener('indie-language', localizeGenres);
compact.addEventListener('change',localizeGenres);
