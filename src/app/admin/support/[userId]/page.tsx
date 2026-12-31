'use client';

import { closeSupportTicket, supportPresence, replyToTicket } from '@/lib/support-close';
import { useSupportHistory } from '@/lib/use-support-history';

import { useAdminBase } from '@/lib/admin-path';
import { useState, useMemo, useEffect, useRef, use } from 'react';
import Image from 'next/image';
import { 
  ArrowLeft, 
  Send, 
  Loader2, 
  User, 
  Bot,
  Shield,
  Headphones,
  CheckCheck,
  ExternalLink,
  MessageSquare,
  Clock,
  Sparkles,
  CheckCircle2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from "@/components/ui/scroll-area";
import { useFirestore, useDoc, useUser } from '@/firebase';
import { collection, doc, updateDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { notifySupportPresence } from '@/app/actions/support-actions';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/hooks/use-toast';
import { PageSkeleton } from '@/components/page-skeleton';

export default function AdminChatPage({ params }: { params: Promise<{ userId: string }> }) {

  const { userId } = use(params);
  return <Chat key={userId} userId={userId} />;
}

function Chat({userId}:{userId:string}) {
  const adminBase = useAdminBase();
  const db = useFirestore();
  const router = useRouter();
  const { user: adminUser } = useUser();
  
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const targetUserRef = useMemo(() => (db ? doc(db, 'users', userId) : null), [db, userId]);
  const { data: targetUserData, loading: userLoading } = useDoc(targetUserRef);
  const targetBizRef = useMemo(() => (db && targetUserData?.activeBusinessId ? doc(db, 'businesses', targetUserData.activeBusinessId) : null), [db, targetUserData?.activeBusinessId]);
  const { data: targetBizData } = useDoc(targetBizRef);

  const history=useSupportHistory(db,userId,scrollRef);
  const {ticket:activeTicket,messages,loading:messagesLoading}=history;
  const ticketId=activeTicket?.id;
  const isUserTyping=activeTicket?.isUserTyping === true;
  const lastId=messages.at(-1)?.id;
  useEffect(()=>{
    if(!ticketId || !adminUser || isResolving || history.error) return;
    const session=doc(collection(db,'support_tickets')).id;
    const entered=supportPresence(db,userId,ticketId,session,true);
    entered.then(first=>{
      if(first) return adminUser.getIdToken().then(token=>notifySupportPresence(userId,token));
    }).catch(()=>toast({variant:'destructive',title:'Falha ao registrar presença no chat.'}));
    return ()=>{
      if(typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      void entered.then(()=>supportPresence(db,userId,ticketId,session,false)).catch(()=>{});
    };
  },[db,userId,ticketId,adminUser,isResolving,history.error]);

  useEffect(()=>{
    if(userLoading || messagesLoading) return;
    const el = scrollRef.current?.querySelector('[data-radix-scroll-area-viewport]');
    if (el && (el.scrollHeight-el.scrollTop-el.clientHeight<200 || el.scrollTop===0)) el.scrollTop=el.scrollHeight;
  },[lastId,isUserTyping,userLoading,messagesLoading]);

  const handleTyping = () => {
    if (!activeTicket || !db) return;

    if (!activeTicket.isSupportTyping) {
      void updateDoc(doc(db, 'support_tickets', activeTicket.id), { isSupportTyping: true }).catch(() => {});
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    typingTimeoutRef.current = setTimeout(() => {
      void updateDoc(doc(db, 'support_tickets', activeTicket.id), { isSupportTyping: false }).catch(() => {});
    }, 3000);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !db || !activeTicket || isResolving || isSending) return;

    const text = message.trim();
    setIsSending(true);
    setMessage('');

    try {
      await replyToTicket(db, userId, activeTicket.id, text);
    } catch (err) {
      setMessage(current=>current || text);
      toast({variant:'destructive',title:'Não foi possível enviar a resposta.'});
    } finally {
      setIsSending(false);
    }
  };

  const handleResolveSupport = async () => {
    if (!db || !ticketId || isResolving) return;
    setIsResolving(true);

    try {
      await closeSupportTicket(db,userId,ticketId);
      toast({title:'Atendimento concluído'});
      router.push(`${adminBase}/support`);
    } catch (err) {
      toast({ variant: "destructive", title: "Erro ao concluir" });
      setIsResolving(false);
    }
  };

  if (history.error) return <div className="p-8 text-center">Não foi possível carregar a conversa. <Button onClick={()=>location.reload()}>Tentar novamente</Button></div>;
  if (userLoading || messagesLoading) {
    return <PageSkeleton />;
  }

  return (
    <div className="h-screen flex flex-col font-body bg-muted/30 overflow-hidden">
      <header className="bg-surface border-b h-16 md:h-24 flex items-center px-4 md:px-6 shrink-0 z-50 shadow-sm backdrop-blur-md bg-surface/95">
        <div className="flex items-center gap-4 flex-1">
          <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full h-10 w-10 text-muted-foreground hover:text-primary">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-3">
             <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
               <User className="w-5 h-5" />
             </div>
             <div>
               <h2 className="text-sm md:text-lg font-black font-headline tracking-tight uppercase leading-none">{targetUserData?.name}</h2>
               <div className="flex items-center gap-2 mt-1">
                  <Badge variant="secondary" className="text-[8px] font-black uppercase h-4 px-1.5">{targetUserData?.membershipStatus}</Badge>
                  <span className="text-[10px] text-muted-foreground truncate max-w-[150px]">{targetBizData?.companyName}</span>
               </div>
             </div>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Button 
            variant="outline" 
            className="hidden sm:flex h-10 rounded-xl gap-2 font-bold text-green-600 border-green-600/20 hover:bg-green-50"
            onClick={handleResolveSupport}
            disabled={isResolving || !activeTicket}
          >
            {isResolving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Concluir Atendimento
          </Button>
          <Button 
            variant="ghost" 
            size="icon" 
            className="sm:hidden text-green-600"
            onClick={handleResolveSupport}
            disabled={isResolving || !activeTicket}
          >
            <CheckCircle2 className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-full">
            <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-[9px] font-black uppercase tracking-widest text-green-600">Sessão Ativa</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col w-full max-w-5xl mx-auto min-h-0 md:p-4 lg:p-6">
        <div className="flex-1 bg-background md:border md:rounded-[2rem] md:shadow-2xl flex flex-col overflow-hidden relative">
          
          <ScrollArea ref={scrollRef} className="flex-1 px-4 py-6 md:p-10">
            <div className="space-y-6">
                {history.more && <Button className="flex mx-auto" variant="outline" disabled={history.expanding} onClick={history.loadMore}>{history.expanding ? 'Carregando…' : 'Ver mensagens anteriores'}</Button>}
              {messages?.map((msg: any) => (
                <div data-message={msg.id} key={msg.id} className={cn("flex animate-in fade-in zoom-in-95 duration-500", msg.sender === 'support' ? "justify-end" : "justify-start")}>
                  <div className={cn("flex gap-2 md:gap-3 max-w-[90%] sm:max-w-[80%]", msg.sender === 'support' ? "flex-row-reverse" : "flex-row")}>
                    <div className={cn("h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-1 shadow-md", msg.sender === 'support' ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>
                      {msg.sender === 'support' ? <Shield className="w-4 h-4" /> : <User className="w-4 h-4" />}
                    </div>
                    <div className="space-y-1">
                      <div className={cn(
                        "p-3 md:p-4 shadow-sm border",
                        msg.sender === 'support' 
                          ? "bg-primary text-white rounded-2xl rounded-tr-none border-transparent" 
                          : (msg.isSystem ? "bg-muted/30 border-dashed rounded-2xl text-[11px] font-bold text-primary italic" : "bg-muted/50 rounded-2xl rounded-tl-none")
                      )}>
                        <p className="text-xs md:text-sm font-medium leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                      </div>
                      <div className={cn("flex items-center gap-1.5 px-1", msg.sender === 'support' ? "justify-end" : "justify-start")}>
                        <span className="text-[8px] font-black uppercase text-muted-foreground opacity-60">
                          {msg.createdAt?.toDate ? msg.createdAt.toDate().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '...'}
                        </span>
                        {msg.sender === 'support' && <CheckCheck className="w-3 h-3 text-primary opacity-40" />}
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {isUserTyping && (
                <div className="flex justify-start animate-in fade-in slide-in-from-left-2 duration-300">
                  <div className="flex gap-2 md:gap-3 items-center">
                    <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0 mt-1 shadow-md">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <div className="bg-muted/50 px-4 py-2 rounded-full flex gap-1 items-center">
                        <div className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-pulse" />
                        <div className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-pulse [animation-delay:0.2s]" />
                        <div className="w-1.5 h-1.5 bg-primary/80 rounded-full animate-pulse [animation-delay:0.4s]" />
                      </div>
                      <span className="text-[8px] font-black uppercase text-muted-foreground ml-1">Usuário está digitando...</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          <div className="p-3 md:p-6 border-t bg-background shrink-0">
             <form onSubmit={handleSendMessage} className="flex items-center gap-2 md:gap-3">
               <Input 
                 value={message}
                 onChange={(e) => {
                   setMessage(e.target.value);
                   handleTyping();
                 }}
                 placeholder="Digite sua resposta técnica ou estratégica..."
                 className="h-12 md:h-14 rounded-xl md:rounded-2xl bg-muted/20 border-transparent focus:ring-primary/20 text-xs md:text-sm font-medium"
                 disabled={!activeTicket || isSending || isResolving}
               />
               <Button 
                type="submit" 
                size="icon" 
                className="h-12 w-12 md:h-14 md:w-14 rounded-xl md:rounded-2xl shadow-xl bg-primary hover:bg-primary/90 shrink-0"
                disabled={!activeTicket || !message.trim() || isSending || isResolving}
               >
                 {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
               </Button>
             </form>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center opacity-30 shrink-0">
        <p className="text-[8px] font-black uppercase tracking-[0.4em]">Root Control - Atendimento VIP Proova</p>
      </footer>
    </div>
  );
}
