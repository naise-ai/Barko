import PolicyPage from "../../components/PolicyPage";
export default function Page() {
  return <PolicyPage title="Privacy" items={[
    ["Account data","Sign-up collects your name and email address. Passwords are stored as salted scrypt hashes and are never shown in the admin panel.","Store administrators can view account names/emails, page-view routes, sign-in events, product interest, cart changes and demo checkout records."],
    ["How activity is used","Activity records support store operations and help verify whether demo checkouts reach the admin panel. We do not collect payment details, delivery addresses or pet-health information in this demo.","MongoDB records remain stored until deleted. A retention, export, correction and deletion workflow has not yet been implemented; do not use this demo with real customer data until those controls are reviewed."]
  ]} />;
}
