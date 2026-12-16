// Landing job strip (landing plan item 8): real open jobs once there are at least 3;
// until then the "First jobs drop soon" card. Never fake jobs.
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { api } from '@/lib/creatory/api'
import { DropSoon, JobCard } from '@/components/creatory/public/Jobs'
import { Section, SectionHeader } from './ui'

const MIN_JOBS = 3

export default function JobStrip() {
  const q = useQuery({ queryKey: ['public-postings', { limit: 8 }], queryFn: () => api.listPublicPostings({ limit: 8 }) })
  if (q.isPending || q.isError) return null
  const jobs = q.data.items ?? []
  return (
    <Section id="jobs">
      {jobs.length >= MIN_JOBS ? (
        <>
          <SectionHeader title="Open jobs right now." />
          <ul className="flex snap-x gap-4 overflow-x-auto pb-4 [scrollbar-width:none]">
            {jobs.map((job) => (
              <li key={job.id} className="w-[300px] shrink-0 snap-start sm:w-[340px]">
                <JobCard job={job} />
              </li>
            ))}
          </ul>
          <div className="mt-8 flex justify-center">
            <Link to="/marketplace" className="inline-flex items-center gap-2 text-[17px] font-medium text-[#1269C1] hover:underline">
              See all jobs <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </>
      ) : (
        <DropSoon />
      )}
    </Section>
  )
}
