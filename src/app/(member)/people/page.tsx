import { Ban, Eye, Inbox, type LucideIcon, Send, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { listBoards } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { listBlocked, listMyRequests, listViewers, listWaiting } from "@/lib/sharing";
import { AddPersonForm, AskForm, BlockedPerson, MyRequest, Viewer, WaitingRequest } from "./forms";

export const metadata: Metadata = { title: "People" };

type SectionProps = { title: string; icon: LucideIcon; shade: string; children: React.ReactNode };

function Section({ title, icon: Picture, shade, children }: SectionProps) {
  return (
    <section className="panel min-w-0 p-6">
      <h2 className="mb-4 flex items-center gap-3 text-lg">
        <span className={`rounded-xl p-2 ${shade}`}><Picture aria-hidden className="size-5" /></span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const Rows = ({ children }: { children: React.ReactNode }) => <ul className="-my-2 divide-y divide-line">{children}</ul>;

export default async function PeoplePage() {
  const user = await requireUser();
  const waiting = listWaiting(user.id);
  const viewers = listViewers(user.id);
  const boards = listBoards(user.id).map((board) => ({
    ...board,
    hasEditors: viewers.some((v) => v.roles[board.id] === "editor"),
  }));
  const requests = listMyRequests(user.id);
  const blocked = listBlocked(user.id);

  return (
    <>
      <h1 className="text-3xl">People</h1>
      <p className="mt-2 text-muted">Choose who can see or edit your boards. Only you can share or delete them.</p>
      <div className="mt-8 space-y-5">
        <Section title="Waiting for you" icon={Inbox} shade="bg-amber-soft text-amber-dark">
          {waiting.length === 0 ? (
            <p className="text-muted">Nobody is waiting for an answer.</p>
          ) : (
            <Rows>
              {waiting.map(({ message, role, ...person }) => (
                <WaitingRequest key={person.id} person={person} note={message} role={role} boards={boards} />
              ))}
            </Rows>
          )}
        </Section>
        <Section title="People with access" icon={Eye} shade="bg-green-soft text-green-dark">
          {viewers.length === 0 ? (
            <p className="text-muted">Your boards are private. Nobody else can see them.</p>
          ) : (
            <Rows>
              {viewers.map(({ roles, ...person }) => (
                <Viewer key={person.id} person={person} roles={roles} boards={boards} />
              ))}
            </Rows>
          )}
        </Section>
        <div className="grid items-start gap-5 md:grid-cols-2">
          <Section title="Add someone" icon={UserPlus} shade="bg-sky-soft text-sky-dark">
            <AddPersonForm boards={boards} />
          </Section>
          <Section title="Ask to see someone's boards" icon={Send} shade="bg-violet-soft text-violet-dark">
            <AskForm />
            {requests.length > 0 && (
              <div className="mt-6 border-t border-line pt-5">
                <h3 className="mb-3 font-medium">Your requests</h3>
                <Rows>
                  {requests.map(({ status, role, ...person }) => <MyRequest key={person.id} person={person} status={status} role={role} />)}
                </Rows>
              </div>
            )}
          </Section>
        </div>
        {blocked.length > 0 && (
          <Section title="Blocked" icon={Ban} shade="bg-coral-soft text-coral-dark">
            <Rows>{blocked.map((person) => <BlockedPerson key={person.id} person={person} />)}</Rows>
          </Section>
        )}
      </div>
    </>
  );
}
