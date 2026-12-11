import { Link, Route, Routes } from 'react-router-dom';
import HostGate from './host/HostGate';
import HomePage from './host/HomePage';
import GamePage from './host/GamePage';
import EnterCodePage from './player/EnterCodePage';
import PlayerPage from './player/PlayerPage';
import ScreenPage from './player/ScreenPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<EnterCodePage />} />
      <Route path="/host" element={<HostGate />}>
        <Route index element={<HomePage />} />
        <Route path=":id" element={<GamePage />} />
      </Route>
      <Route path="/screen/:code" element={<ScreenPage />} />
      <Route path="/:code" element={<PlayerPage />} />
      <Route path="*" element={<p className="p-8 text-center">Страница не найдена. <Link to="/" className="underline">На главную</Link></p>} />
    </Routes>
  );
}
