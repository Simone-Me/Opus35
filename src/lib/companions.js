// People linked to one concert: accepted invitations in both directions, plus
// the ones the user sent and that are still waiting for an answer.
export function getConcertCompanions(invitations, workId, concertDate) {
  if (!workId || !concertDate) {
    return [];
  }

  return invitations.filter(
    (item) =>
      item.work_id === workId &&
      item.concert_date === concertDate &&
      (item.status === "accepted" ||
        (item.status === "pending" && item.direction === "sent")),
  );
}
