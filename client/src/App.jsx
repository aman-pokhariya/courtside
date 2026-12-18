// Every page of the site and the URL that shows it.
import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import FullPageSpinner from './components/FullPageSpinner.jsx';
import ScrollManager from './components/ScrollManager.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';
import Blog from './pages/public/Blog.jsx';
import Home from './pages/public/Home.jsx';
import NotFound from './pages/public/NotFound.jsx';
import PostDetail from './pages/public/PostDetail.jsx';
import ProjectDetail from './pages/public/ProjectDetail.jsx';

// lazy() puts code in separate files that download only when that page opens.
// Visitors never download the dashboard, and only AmanOS fans download AmanOS.
const OsPage = lazy(() => import('./features/os/OsPage.jsx'));
const AdminLayout = lazy(() => import('./layouts/AdminLayout.jsx'));
const Login = lazy(() => import('./pages/admin/Login.jsx'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
const ProfilePage = lazy(() => import('./pages/admin/ProfilePage.jsx'));
const SecurityPage = lazy(() => import('./pages/admin/SecurityPage.jsx'));
const ResourceList = lazy(() => import('./pages/admin/ResourceList.jsx'));
const ResourceForm = lazy(() => import('./pages/admin/ResourceForm.jsx'));

export default function App() {
  return (
    <>
      <ScrollManager />
      <Suspense fallback={<FullPageSpinner />}>
        <Routes>
          {/* Public site: anyone can view these */}
          <Route element={<PublicLayout />}>
            <Route index element={<Home />} />
            <Route path="projects/:slug" element={<ProjectDetail />} />
            <Route path="blog" element={<Blog />} />
            <Route path="blog/:slug" element={<PostDetail />} />
            <Route path="*" element={<NotFound />} />
          </Route>

          {/* AmanOS: the desktop version of the site (Part 20) */}
          <Route path="os" element={<OsPage />} />

          {/* Dashboard: AdminLayout sends you to the login page if you aren't logged in */}
          <Route path="admin/login" element={<Login />} />
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="security" element={<SecurityPage />} />
            <Route path=":resource" element={<ResourceList />} />
            <Route path=":resource/new" element={<ResourceForm />} />
            <Route path=":resource/:id" element={<ResourceForm />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
