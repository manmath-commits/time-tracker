// Sample data for the prototype. In the product, accounts, projects and assigned tasks come from the
// company platform and the password check happens on the server. Delete this file when that exists.
// The company folder is for work outside any project. It starts empty; a Project Manager, HR or the
// Company Admin adds tasks to it. A user sees only the tasks assigned to them, so an empty folder is hidden.
export const ASSIGNED = [
  { id: 'pr0', name: 'Tech Exactly', color: '#6E6E76', isCompany: true, tasks: [] },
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
