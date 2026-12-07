// Sample data for the prototype. In the product, accounts, projects and assigned tasks come from the
// company platform and the password check happens on the server. Delete this file when that exists.
// Under the company are the FMS (flows with no project management): time is tracked on the FMS itself.
// Under a project, time is tracked on its tasks. A user gets a whole project or only selected tasks.
export const ASSIGNED = [
  { id: 'pr0', name: 'Tech Exactly', color: '#6E6E76', isCompany: true, tasks: [
    { id: 'f1', name: 'Leave FMS' }, { id: 'f2', name: 'Help Slip' }, { id: 'f3', name: 'Technical Help Ticket' } ] },
  { id: 'pr1', name: 'Client Portal', color: '#2F5D8A', tasks: [
    { id: 't11', name: 'Requirement' }, { id: 't12', name: 'Design' }, { id: 't13', name: 'Development' }, { id: 't14', name: 'Testing' },
    { id: 't15', name: 'Client demo support' } ] },
  { id: 'pr2', name: 'Mobile App', color: '#1F8A7E', tasks: [
    { id: 't23', name: 'Development' }, { id: 't24', name: 'Testing' } ] },
];

export const ACCOUNTS = [
  { email: 'employee@example.com', password: 'demo1234', name: 'Aarav Mehta', role: 'employee', roleLabel: 'Employee' },
  { email: 'hr@example.com', password: 'demo1234', name: 'Neha Kulkarni', role: 'hr', roleLabel: 'Human Resources' },
];
