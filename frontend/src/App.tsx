import { BrowserRouter, Route, Routes } from 'react-router'
import Layout from './components/Layout'
import Home from './pages/Home'
import Hospitals from './pages/Hospitals'
import Compare from './pages/Compare'
import Queue from './pages/Queue'
import ForHospitals from './pages/ForHospitals'
import HospitalDetail from './pages/HospitalDetail'
import ComingNext from './pages/ComingNext'
import Admin from './pages/Admin'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="hospitals" element={<Hospitals />} />
          <Route path="hospitals/:id" element={<HospitalDetail />} />
          <Route path="compare" element={<Compare />} />
          <Route path="queue" element={<Queue />} />
          <Route path="for-hospitals" element={<ForHospitals />} />
          <Route path="admin" element={<Admin />} />
          <Route path="*" element={<ComingNext title="Page not found" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
