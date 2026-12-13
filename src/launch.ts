declare const WORKER_SOURCE: string

export function launch() {
  const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))
  try {
    const worker = new Worker(url)
    return {
      worker,
      stop() {
        worker.terminate()
        URL.revokeObjectURL(url)
      },
    }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}
