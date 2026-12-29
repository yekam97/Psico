"use client";

const ROLE: Record<string, string> = { ADMIN: "Administración", PSYCHOLOGIST: "Profesional", PATIENT: "Paciente" };

import { useState, useEffect, useRef } from "react";
import { MessageSquare, X, Send, User, ChevronLeft } from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import { useSession } from "next-auth/react";

/** Abre el chat con una persona desde cualquier pantalla. */
export const openChat = (userId: string) => window.dispatchEvent(new CustomEvent("open-chat", { detail: userId }));

export default function ChatWidget() {
    const { data: session } = useSession();
    const [isOpen, setIsOpen] = useState(false);
    const [view, setView] = useState<"contacts" | "chat">("contacts");
    const [contacts, setContacts] = useState<any[]>([]);
    const [selectedContact, setSelectedContact] = useState<any>(null);
    const [messages, setMessages] = useState<any[]>([]);
    const [newMessage, setNewMessage] = useState("");
    const [loading, setLoading] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);

    const fetchContacts = async () => {
        try {
            const res = await axios.get("/api/chat/contacts");
            setContacts(res.data);
        } catch (e) {
            console.error(e);
        }
    };

    const fetchMessages = async (contactId: string) => {
        try {
            const res = await axios.get(`/api/chat/messages?contactId=${contactId}`);
            setMessages(res.data);
            // Mark as read when messages are fetched (opening chat)
            await axios.put("/api/chat/messages", { senderId: contactId });
            // Refresh contacts to update badges
            fetchContacts();
        } catch (e) {
            console.error(e);
        }
    };

    useEffect(() => {
        const interval = setInterval(() => fetchContacts(), 5000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (isOpen) {
            fetchContacts();
        }
    }, [isOpen]);

    useEffect(() => {
        const onOpen = async (e: Event) => {
            setIsOpen(true);
            try {
                const res = await axios.get("/api/chat/contacts");
                setContacts(res.data);
                const contact = res.data.find((c: any) => c.id === (e as CustomEvent<string>).detail);
                if (contact) { setSelectedContact(contact); setView("chat"); }
            } catch (err) {
                console.error(err);
            }
        };
        window.addEventListener("open-chat", onOpen);
        return () => window.removeEventListener("open-chat", onOpen);
    }, []);

    useEffect(() => {
        if (selectedContact) {
            fetchMessages(selectedContact.id);
            const interval = setInterval(() => fetchMessages(selectedContact.id), 5000);
            return () => clearInterval(interval);
        }
    }, [selectedContact]);

    useEffect(() => {
        scrollRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newMessage.trim() || !selectedContact) return;

        try {
            const res = await axios.post("/api/chat/messages", {
                receiverId: selectedContact.id,
                content: newMessage
            });
            setMessages([...messages, res.data]);
            setNewMessage("");
        } catch (e: any) {
            toast.error(e.response?.data?.error || "No se pudo enviar el mensaje.");
        }
    };

    if (!session) return null;

    const totalUnread = contacts.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

    return (
        <div className="fixed bottom-4 right-4 md:bottom-8 md:right-8 z-[90] print:hidden">
            {!isOpen ? (
                <button
                    onClick={() => setIsOpen(true)}
                    aria-label={totalUnread ? `Abrir el chat, ${totalUnread} mensajes sin leer` : "Abrir el chat"}
                    className="bg-primary text-white p-3.5 md:p-4 rounded-full shadow-2xl hover:scale-110 transition-all group relative"
                >
                    <MessageSquare size={28} />
                    {totalUnread > 0 && (
                        <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-full border-2 border-white animate-bounce-subtle">
                            {totalUnread > 9 ? "+9" : totalUnread}
                        </span>
                    )}
                    <span className="absolute right-full mr-4 bg-white text-gray-800 px-4 py-2 rounded-xl text-sm font-bold shadow-xl opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap border border-gray-100">
                        Chat del centro
                    </span>
                </button>
            ) : (
                <div className="bg-white w-[calc(100vw-2rem)] max-w-[350px] h-[min(500px,calc(100dvh-6rem))] rounded-[2.5rem] shadow-2xl border border-gray-100 flex flex-col overflow-hidden animate-in slide-in-from-bottom-8 duration-300">
                    {/* Header */}
                    <div className="p-6 bg-primary text-white flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            {view === "chat" && (
                                <button aria-label="Volver a los contactos" className="p-2 -m-2" onClick={() => { setView("contacts"); setSelectedContact(null); }}>
                                    <ChevronLeft size={20} />
                                </button>
                            )}
                            <div>
                                <h4 className="font-bold text-sm">
                                    {view === "contacts" ? "Centro de Mensajería" : selectedContact.name}
                                </h4>
                                <p className="text-xs opacity-80 uppercase tracking-widest font-bold">
                                    {view === "contacts" ? "Contactos Disponibles" : ROLE[selectedContact.role]}
                                </p>
                            </div>
                        </div>
                        <button aria-label="Cerrar el chat" onClick={() => setIsOpen(false)} className="p-2 hover:bg-white/20 p-1 rounded-full transition-colors">
                            <X size={20} />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto p-4 bg-gray-50/50">
                        {view === "contacts" ? (
                            <div className="space-y-2">
                                {contacts.length === 0 ? (
                                    <p className="text-center text-gray-600 text-sm mt-20">No tienes contactos asignados aún.</p>
                                ) : (
                                    contacts.map((c) => (
                                        <button
                                            key={c.id}
                                            onClick={() => { setSelectedContact(c); setView("chat"); }}
                                            className="w-full flex items-center gap-3 p-3 bg-white rounded-2xl hover:bg-primary/5 transition-all text-left border border-gray-100 group"
                                        >
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${c.role === 'ADMIN' ? 'bg-primary/10 text-primary' :
                                                c.role === 'PSYCHOLOGIST' ? 'bg-secondary/10 text-secondary' : 'bg-tertiary/10 text-tertiary'
                                                }`}>
                                                {c.name?.charAt(0) || "U"}
                                            </div>
                                            <div className="flex-1 overflow-hidden">
                                                <p className="text-sm font-bold text-gray-800 truncate">{c.name}</p>
                                                <p className="text-xs text-gray-600 uppercase font-bold">{ROLE[c.role]}</p>
                                            </div>
                                            {c.unreadCount > 0 && (
                                                <div className="bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-full">
                                                    {c.unreadCount}
                                                </div>
                                            )}
                                        </button>
                                    ))
                                )}
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {messages.map((m, i) => {
                                    const isMe = m.senderId === (session.user as any).id;
                                    return (
                                        <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                                            <div className={`max-w-[80%] p-3 rounded-2xl text-sm ${isMe ? 'bg-primary text-white rounded-tr-none shadow-lg' : 'bg-white text-gray-800 rounded-tl-none border border-gray-100 shadow-sm'
                                                }`}>
                                                <p className="whitespace-pre-wrap break-words">{m.content}</p>
                                                <p className={`text-xs mt-1 ${isMe ? 'text-white/80' : 'text-gray-600'}`}>
                                                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                                <div ref={scrollRef} />
                            </div>
                        )}
                    </div>

                    {/* Input */}
                    {view === "chat" && (
                        <form onSubmit={handleSend} className="p-4 bg-white border-t border-gray-100 flex gap-2">
                            <input
                                value={newMessage}
                                onChange={(e) => setNewMessage(e.target.value)}
                                placeholder="Escribe un mensaje..." aria-label="Mensaje"
                                className="flex-1 bg-gray-50 border-none rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/20"
                            />
                            <button
                                type="submit"
                                aria-label="Enviar"
                                className="bg-primary text-white p-3 rounded-xl hover:bg-primary-dark transition-all shadow-md"
                            >
                                <Send size={18} />
                            </button>
                        </form>
                    )}
                </div>
            )}
            <style jsx>{`
                .animate-bounce-subtle {
                    animation: bounce-subtle 2s infinite ease-in-out;
                }
                @keyframes bounce-subtle {
                    0%, 100% { transform: translateY(0); }
                    50% { transform: translateY(-3px); }
                }
            `}</style>
        </div>
    );
}
