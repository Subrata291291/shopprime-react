
import { Outlet } from "react-router-dom";

import Header from "../components/common/Header";
import Footer from "../components/common/Footer";
import ChatWidget from "../components/chatbot/ChatWidget";

import "../components/chatbot/chatbot.css";

export default function MainLayout() {
  return (
    <>
      <Header />

      <Outlet />

      <Footer />

      <ChatWidget />
    </>
  );
}
