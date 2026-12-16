const nyClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York', dateStyle: 'short', timeStyle: 'medium'
});
const roundPlan = [
  ['idan_tsur', 'idan_shitrit'], ['shay_shindelhaim', 'yossi_antar'],
  ['idan_shitrit', 'idan_tsur'], ['yossi_antar', 'shay_shindelhaim'],
  ['idan_tsur']
];
const openingPlan = ['yossi_antar','yossi_antar','idan_tsur','idan_shitrit','shay_shindelhaim'];
const roundNames = {
  idan_shitrit: 'עידן שטרית', idan_tsur: 'עידן צור',
  shay_shindelhaim: 'שיי שינדלהיים', yossi_antar: 'יוסי ענטר'
};
const previousUsernames = {
  idan_shitrit: 'idan', idan_tsur: 'idan_tzur',
  shay_shindelhaim: 'shay_shiendelhaim', yossi_antar: 'yosi_antar'
};
function rosterAccount(users, username) {
  return users.find(u=>u.username===username) ??
    users.find(u=>u.username===previousUsernames[username]);
}
function weeklyRounds(state, now) {
  const [today, time] = nyClock.format(now).split(' ');
  const monday = new Date(today+'T12:00:00Z');
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
  const days = roundPlan.map((plan, index) => {
    const date = new Date(+monday+index*86400000).toISOString().slice(0,10);
    const opening = roundNames[openingPlan[index]];
    return {date, opening, slots:plan.map((username, i) => {
      const slot = i === 0 ? '11:30' : '15:00';
      const key = date+' '+slot;
      const deadline = i === 0 ? '12:00:00' : '15:30:00';
      const scheduled = rosterAccount(state.users,username);
      const update = state.weeklyRounds?.[key] ?? {};
      const assignee = state.users.find(u => u.id === update.user) ?? scheduled;
      return {key, slot, user:assignee?.id, name:assignee===scheduled ? roundNames[username] : (roundNames[assignee?.username] ?? assignee?.name),
        changed:!!scheduled && scheduled.id !== assignee?.id,
        previous:roundNames[username], status:update.status ?? 'pending',updatedBy:update.updatedByName,
        overdue:date < today || (date === today && time >= deadline),
        started:date < today || (date === today && time >= slot+':00')};
    })};
  });
  return {days, today, time};
}
