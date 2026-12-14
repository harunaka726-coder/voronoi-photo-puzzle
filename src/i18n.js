export const LANGS = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'zh', label: '中文' },
  { id: 'ja', label: '日本語' },
]

export const APP_NAME = 'Voronoi Photo Puzzle'

const dict = {
  en: {
    appName: APP_NAME,
    howTo: 'How to play',
    privacy: 'Privacy Policy',
    contact: 'Contact',
    otherWorks: 'Other works',
    upload: 'Upload photo',
    demo: 'Sample image',
    share: 'Share puzzle',
    shuffle: 'Shuffle',
    showSeeds: 'Show seeds',
    showBorders: 'Show borders',
    language: 'Language',
    auto: 'Auto',
    pieces: 'Pieces',
    shareCopied: 'Share link copied',
    shareFailed: 'Could not create share link (image too large)',
    completed: 'Completed',
    howToTitle: 'How to play',
    howToIntro: 'Restore the photo by dragging each seed point back to its original place.',
    howToSteps: [
      'Upload a photo or use the sample image.',
      'Choose 12, 20, or 36 pieces, then shuffle.',
      'Drag each seed near its home — it snaps within 15px.',
      'When every piece is locked, the borders fade and the photo is whole again.',
      'Share your custom puzzle with the share button (link includes your photo).',
    ],
    backHome: 'Back to puzzle',
    progress: 'Progress',
  },
  es: {
    appName: APP_NAME,
    howTo: 'Cómo jugar',
    privacy: 'Política de privacidad',
    contact: 'Contacto',
    otherWorks: 'Otros trabajos',
    upload: 'Subir foto',
    demo: 'Imagen de muestra',
    share: 'Compartir puzzle',
    shuffle: 'Barajar',
    showSeeds: 'Mostrar semillas',
    showBorders: 'Mostrar bordes',
    language: 'Idioma',
    auto: 'Auto',
    pieces: 'Piezas',
    shareCopied: 'Enlace copiado',
    shareFailed: 'No se pudo crear el enlace (imagen demasiado grande)',
    completed: '¡Completado!',
    howToTitle: 'Cómo jugar',
    howToIntro: 'Restaura la foto arrastrando cada semilla a su posición original.',
    howToSteps: [
      'Sube una foto o usa la imagen de muestra.',
      'Elige 12, 20 o 36 piezas y baraja.',
      'Arrastra cada semilla cerca de su origen — se fija a 15px.',
      'Cuando todas estén fijas, los bordes desaparecen.',
      'Comparte tu puzzle con el botón de compartir.',
    ],
    backHome: 'Volver al puzzle',
    progress: 'Progreso',
  },
  zh: {
    appName: APP_NAME,
    howTo: '玩法说明',
    privacy: '隐私政策',
    contact: '联系',
    otherWorks: '其他作品',
    upload: '上传照片',
    demo: '示例图片',
    share: '分享拼图',
    shuffle: '打乱',
    showSeeds: '显示母点',
    showBorders: '显示边界',
    language: '语言',
    auto: '自动',
    pieces: '块数',
    shareCopied: '已复制分享链接',
    shareFailed: '无法创建分享链接（图片过大）',
    completed: '完成！',
    howToTitle: '玩法说明',
    howToIntro: '将每个母点拖回原始位置，即可还原照片。',
    howToSteps: [
      '上传照片或使用示例图片。',
      '选择 12、20 或 36 块，然后打乱。',
      '将母点拖到原点附近（15px 内自动吸附）。',
      '全部锁定后，边界消失，照片恢复完整。',
      '可用分享按钮生成包含你照片的链接。',
    ],
    backHome: '返回拼图',
    progress: '进度',
  },
  ja: {
    appName: APP_NAME,
    howTo: '遊び方',
    privacy: 'プライバシーポリシー',
    contact: 'お問い合わせ',
    otherWorks: 'その他の作品',
    upload: '写真をアップロード',
    demo: 'サンプル画像',
    share: 'パズルをシェア',
    shuffle: 'シャッフル',
    showSeeds: '母点を表示',
    showBorders: '境界線を表示',
    language: '言語',
    auto: '自動',
    pieces: 'ピース数',
    shareCopied: 'シェア用リンクをコピーしました',
    shareFailed: 'シェアリンクを作成できませんでした（画像が大きすぎます）',
    completed: '完成！',
    howToTitle: '遊び方',
    howToIntro: '各母点を元の位置へドラッグして、写真を復元します。',
    howToSteps: [
      '写真をアップロードするか、サンプル画像を使います。',
      'ピース数（12 / 20 / 36）を選び、シャッフルします。',
      '母点を元の位置の近くへドラッグすると、15px以内でスナップします。',
      'すべてロックされると境界線が消え、写真がひとつに戻ります。',
      'シェアボタンで、アップロード画像付きのクイズURLを送れます。',
    ],
    backHome: 'パズルに戻る',
    progress: '進捗',
  },
}

export function detectLang() {
  const raw = (navigator.language || 'en').toLowerCase()
  if (raw.startsWith('ja')) return 'ja'
  if (raw.startsWith('es')) return 'es'
  if (raw.startsWith('zh')) return 'zh'
  return 'en'
}

export function t(lang, key) {
  const pack = dict[lang] || dict.en
  return pack[key] ?? dict.en[key] ?? key
}
