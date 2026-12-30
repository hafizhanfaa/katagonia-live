// Mencatat nama mikrofon yang dibuka halaman.
window.__mikrofon = [];
const buka = navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices);
if (buka) navigator.mediaDevices.getUserMedia = async (options) => {
  const stream = await buka(options);
  window.__mikrofon.push(stream.getAudioTracks()[0].label);
  return stream;
};
