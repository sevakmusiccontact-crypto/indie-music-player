(() => {
  const BUCKET = 'profile-avatars';
  const SIDE = 512;
  const SOURCE_LIMIT = 15 * 1024 * 1024;
  const UPLOAD_LIMIT = 512 * 1024;
  const get = id => document.getElementById(id);
  const ascii = (bytes, start, end) => String.fromCharCode(...bytes.slice(start, end));

  async function imageType(file) {
    const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
    if ([137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) return 'png';
    if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'webp';
    const brands = [ascii(bytes, 8, 12)];
    for (let i = 16; i + 4 <= bytes.length; i += 4) brands.push(ascii(bytes, i, i + 4));
    if (ascii(bytes, 4, 8) === 'ftyp' && brands.some(brand => /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(brand))) return 'heic';
    throw new Error('Unsupported photo format.');
  }

  async function decode(blob) {
    const image = new Image();
    const url = URL.createObjectURL(blob);
    try {
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function loadImage(file) {
    if (file.size < 12 || file.size > SOURCE_LIMIT) throw new Error('Choose a photo up to 15 MB.');
    const type = await imageType(file);
    let image;
    try {
      image = await decode(file);
    } catch {
      if (type !== 'heic') throw new Error('Could not read this photo.');
      try {
        const { heicTo } = await import('./vendor/heic-to-csp.js');
        image = await decode(await heicTo({ blob: file, type: 'image/jpeg', quality: .94 }));
      } catch {
        throw new Error('Could not read this photo.');
      }
    }
    if (!image.naturalWidth || !image.naturalHeight
        || image.naturalWidth * image.naturalHeight > 48_000_000) throw new Error('This photo is too large to process.');
    return image;
  }

  function objectPath(value, owner) {
    const start = `${BUCKET}/${owner}/`;
    return value?.startsWith(start) && /^[0-9a-f-]{36}\.jpg$/.test(value.slice(start.length))
      ? value.slice(BUCKET.length + 1) : null;
  }

  window.createProfileAvatarEditor = function ({ client, getUser, getAvatar, setAvatar, status }) {
    const field = get('profilePhotoField');
    const avatar = get('profileAvatar');
    const initial = get('profileInitial');
    const avatarButton = get('profileAvatarButton');
    const source = get('profilePhotoFile');
    const canvas = get('profilePhotoCrop');
    const crop = get('profilePhotoControls');
    const save = get('profilePhotoSave');
    const remove = get('profilePhotoRemove');
    const zoom = get('profilePhotoZoom');
    const horizontal = get('profilePhotoHorizontal');
    const vertical = get('profilePhotoVertical');
    let image, objectUrl, renderedValue, renderedOwner;
    let renderVersion = 0, editVersion = 0, busy = false, photoState = 'idle';
    const enabled = document.querySelector('meta[name="indie-avatar-editor"]')?.content === 'enabled' && !!client;

    function cleanPreview() {
      editVersion++;
      image = null;
      photoState = 'idle';
      source.value = '';
      crop.hidden = true;
      canvas.getContext('2d').clearRect(0, 0, SIDE, SIDE);
    }

    function draw() {
      if (!image) return;
      const context = canvas.getContext('2d');
      const scale = SIDE / Math.min(image.naturalWidth, image.naturalHeight) * Number(zoom.value);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, SIDE, SIDE);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, -(w - SIDE) * Number(horizontal.value), -(h - SIDE) * Number(vertical.value), w, h);
    }

    async function updateControls() {
      const owner = getUser()?.id;
      field.hidden = !enabled || !owner;
      avatarButton.disabled = !enabled || !owner;
      remove.hidden = !getAvatar();
    }

    async function render(value, owner) {
      if (value && value === renderedValue && owner === renderedOwner && !avatar.hidden) return true;
      const version = ++renderVersion;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = renderedValue = renderedOwner = null;
      avatar.hidden = true;
      if (initial) initial.hidden = false;
      avatar.removeAttribute('src');
      if (!value || !owner) return true;

      let url;
      let privateUrl;
      try {
        if (value.startsWith(BUCKET + '/')) {
          const path = objectPath(value, owner);
          if (!path || !client) return false;
          const { data, error } = await client.storage.from(BUCKET).download(path);
          if (version !== renderVersion || getUser()?.id !== owner || error || !data) return false;
          url = privateUrl = URL.createObjectURL(data);
        } else {
          const legacy = new URL(value);
          if (legacy.protocol !== 'https:' || legacy.username || legacy.password) return false;
          url = legacy.href;
        }

        avatar.src = url;
        await avatar.decode();
        if (version !== renderVersion || getUser()?.id !== owner) return false;
        objectUrl = privateUrl;
        privateUrl = null;
        renderedValue = value;
        renderedOwner = owner;
        avatar.hidden = false;
        if (initial) initial.hidden = true;
        return true;
      } catch {
        if (version === renderVersion) avatar.removeAttribute('src');
        return false;
      } finally {
        if (privateUrl) URL.revokeObjectURL(privateUrl);
      }
    }

    source.onchange = async () => {
      const file = source.files[0];
      cleanPreview();
      if (!file || !enabled || busy || !getUser()) return;
      const version = editVersion;
      photoState = 'loading';
      status('Please wait…');
      try {
        const loaded = await loadImage(file);
        if (version !== editVersion || !getUser()) return;
        image = loaded;
        photoState = 'ready';
        zoom.value = '1';
        horizontal.value = vertical.value = '0.5';
        draw();
        crop.hidden = false;
        status('');
      } catch (error) {
        if (version !== editVersion) return;
        photoState = 'invalid';
        status(error.message || 'Could not read this photo.');
      }
    };
    for (const input of [zoom, horizontal, vertical]) input.addEventListener('input', draw);

    async function apply(deleting) {
      const owner = getUser()?.id;
      if (!enabled || !owner || busy || (!deleting && !image)) return false;
      busy = true;
      save.disabled = remove.disabled = source.disabled = true;
      status('Please wait…');
      try {
        const body = deleting ? undefined : await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .9));
        if (getUser()?.id !== owner) return false;
        if (!deleting && (!body || body.type !== 'image/jpeg' || body.size > UPLOAD_LIMIT)) throw new Error();
        const { data, error } = await client.functions.invoke('profile-avatar', {
          method: deleting ? 'DELETE' : 'POST',
          ...(body ? { body, headers: { 'Content-Type': 'image/jpeg' } } : {}),
        });
        if (getUser()?.id !== owner) return false;
        if (error || !data || (deleting ? data.avatar_url !== null : !objectPath(data.avatar_url, owner))) throw new Error();
        const rendered = await setAvatar(data.avatar_url);
        if (getUser()?.id !== owner) return false;
        cleanPreview();
        if (rendered === false) {
          status('Photo saved, but it could not be displayed. Refresh the profile.');
          return false;
        }
        status(deleting ? 'Photo removed.' : 'Photo saved.');
        return true;
      } catch {
        if (getUser()?.id === owner) status('Could not update your photo. Please try again.');
        return false;
      } finally {
        busy = false;
        save.disabled = remove.disabled = source.disabled = false;
      }
    }
    save.onclick = () => void apply(false);
    remove.onclick = () => void apply(true);
    function savePendingPhoto() {
      if (busy || photoState === 'loading') {
        status('Please wait…');
        return false;
      }
      if (photoState === 'invalid') return false;
      return photoState === 'ready' ? apply(false) : true;
    }

    return { render, cleanPreview, updateControls, savePendingPhoto };
  };
})();
