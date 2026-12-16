// An approved video's public answer (Phase 7 card 1): where it stands, Publish /
// Take down, and Download (the clean file; each download is logged).
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/creatory/api'
import { Button } from '../ui'

const LINE = {
  processing: 'Making the public copy',
  ready: 'Ready to go live',
  published: 'Live on your pages',
  withdrawn: 'Off your pages',
}

export default function AnswerActions({ answer, postingId }) {
  const qc = useQueryClient()
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['posting-submissions', postingId] })
    qc.invalidateQueries({ queryKey: ['submission-review'] })
  }
  const status = useMutation({
    mutationFn: (action) => api.setAnswerStatus({ answer_id: answer.id, action }),
    onSuccess: (_, action) => {
      toast.success(action === 'publish' ? 'Your answer is live' : 'Taken off your pages')
      refresh()
    },
    onError: (e) => toast.error(e.message),
  })
  const download = useMutation({
    mutationFn: () => api.getDownloadUrl({ answer_id: answer.id }),
    onSuccess: (d) => {
      const a = document.createElement('a')
      a.href = d.url
      a.rel = 'noopener'
      a.target = '_blank'
      a.download = ''
      a.click()
    },
    onError: (e) => toast.error(e.message),
  })
  if (!answer) return null
  return (
    <div className="space-y-3">
      <p className="text-[17px] font-medium text-neutral-900">{answer.error ? 'The public copy failed. We’ll make it again.' : LINE[answer.status]}</p>
      <div className="flex flex-wrap gap-3">
        {answer.can_publish && (
          <Button variant="primary" leftIcon={Eye} loading={status.isPending} onClick={() => status.mutate('publish')}>
            Publish
          </Button>
        )}
        {answer.can_withdraw && answer.status === 'published' && (
          <Button variant="outline" leftIcon={EyeOff} loading={status.isPending} onClick={() => status.mutate('withdraw')}>
            Take down
          </Button>
        )}
        {answer.can_download && (
          <Button variant="outline" leftIcon={Download} loading={download.isPending} onClick={() => download.mutate()}>
            Download
          </Button>
        )}
      </div>
    </div>
  )
}
