import Header from './Header'
import Footer from './Footer'
import Sidebar from './SideBar'
import AlerteRetards from './AlerteRetards'
const Template = ({page="accueil", children, userT}) => <><Header Page={page}/>
<AlerteRetards/>
<div className="childrenwrapper"><Sidebar userT={userT}/>{children}</div>
            <Footer/></>

export default Template
