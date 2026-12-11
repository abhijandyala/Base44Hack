import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from '@/components/Layout'
import Answers from '@/pages/Answers'
import ContributorTask from '@/pages/ContributorTask'
import GroupReview from '@/pages/GroupReview'
import PublicAnswer from '@/pages/PublicAnswer'
import Questions from '@/pages/Questions'
import Tasks from '@/pages/Tasks'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public, signed-out answer page: no app chrome, no fixture controls. */}
        <Route path="/a/:slug" element={<PublicAnswer />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/questions" replace />} />
          <Route path="/questions" element={<Questions />} />
          <Route path="/groups" element={<GroupReview />} />
          <Route path="/groups/:groupId" element={<GroupReview />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/tasks/:taskId" element={<Tasks />} />
          <Route path="/answers" element={<Answers />} />
          <Route path="/contribute" element={<ContributorTask />} />
          <Route path="/contribute/:taskId" element={<ContributorTask />} />
          <Route path="*" element={<Navigate to="/questions" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
