import { useEffect, useState } from 'react'
import { getOwnSignature, saveOwnSignature } from '../auth/authApi'
import '../validations/WorkPages.css'
import './SignaturePage.css'

function SignaturePage() {
  const [current, setCurrent] = useState('')
  const [preview, setPreview] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    getOwnSignature()
      .then((r) => { if (mounted) setCurrent(r?.dataUrl ?? '') })
      .catch((e) => { if (mounted && e.status !== 404) setError(e.message) })
      .finally(() => { if (mounted) setIsLoading(false) })
    return () => { mounted = false }
  }, [])

  function handleFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setMessage('')
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      setError('La signature doit être une image de 2 Mo maximum.')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => { if (typeof reader.result === 'string') { setPreview(reader.result); setError('') } }
    reader.onerror = () => setError('Impossible de lire le fichier.')
    reader.readAsDataURL(file)
  }

  async function handleSave() {
    setError('')
    try {
      await saveOwnSignature(preview)
      setCurrent(preview)
      setPreview('')
      setMessage('Votre signature a été enregistrée.')
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section className="content-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">MON ESPACE</p>
          <h1>Ma signature</h1>
          <p className="page-description">Elle sert à apposer vos visas d’un clic. Personne d’autre ne peut la voir ni l’utiliser.</p>
        </div>
      </div>
      <div className="signature-box">
        {isLoading ? <p role="status">Chargement…</p> : current
          ? <img alt="Votre signature enregistrée" src={current} />
          : <p>Aucune signature enregistrée pour le moment.</p>}
        <label>
          {current ? 'Remplacer ma signature' : 'Choisir ma signature (image)'}
          <input accept="image/*" type="file" onChange={handleFile} />
        </label>
        {preview && (
          <>
            <img alt="Aperçu de la nouvelle signature" src={preview} />
            <button type="button" onClick={handleSave}>Enregistrer cette signature</button>
          </>
        )}
        {message && <p role="status">{message}</p>}
        {error && <p className="work-alert" role="alert">{error}</p>}
      </div>
    </section>
  )
}

export default SignaturePage
