export const productVideoCapabilities = {
  defaults: { model: 'seedance-2-5-flash', aspectRatio: '9:16', resolution: '480p', duration: 15, generateAudio: true },
  aliases: {},
  minDuration: 4,
  maxDuration: 60,
  models: [{
    id: 'seedance-2-5-flash', label: 'Seedance 2.5 Flash',
    aspectRatios: ['9:16'], resolutions: ['480p', '720p'], maxImages: 10, maxAudios: 5,
  }],
};
