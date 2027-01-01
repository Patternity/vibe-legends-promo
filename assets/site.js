const video = document.querySelector('video')
const play = document.querySelector('.toggle')
function start() {
  video.controls = true
  play.hidden = true
  video.play().catch(() => {
    play.hidden = false
  })
}
play.addEventListener('click', start)
document.querySelector('.quiet').addEventListener('click', start)
document.querySelectorAll('.thumbs button').forEach((button) =>
  button.addEventListener('click', () => {
    video.pause()
    const label = button.getAttribute('aria-label')
    video.setAttribute('aria-label', label)
    video.poster = button.dataset.clip + '.jpg'
    video.src = button.dataset.clip + '.mp4'
    video.controls = false
    play.hidden = false
    document.querySelector('.caption span').textContent = label
    document.querySelector('.thumbs [aria-pressed=true]').setAttribute('aria-pressed', 'false')
    button.setAttribute('aria-pressed', 'true')
  }),
)
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) video.pause()
}).observe(video)
