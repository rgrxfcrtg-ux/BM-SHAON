export const PRESET_MATCH_IMAGES = [
  {
    label: 'Bermuda Map',
    url: '/src/assets/images/map_bermuda_clash_1796929022511.jpg',
  },
  {
    label: 'Clash Squad',
    url: '/src/assets/images/map_clash_squad_1796929024689.jpg',
  },
  {
    label: 'STB Arena',
    url: '/src/assets/images/stb_hero_arena_1796929024682.jpg',
  },
];

export async function compressMatchImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('সঠিক ছবি নির্বাচন করুন।'));
      img.onload = () => {
        const maxWidth = 640;
        const maxHeight = 360;
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ছবি প্রসেস করা যায়নি।'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 140000) {
          resolve(canvas.toDataURL('image/jpeg', 0.52));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
