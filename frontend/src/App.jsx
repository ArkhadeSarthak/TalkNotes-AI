import { BrowserRouter } from 'react-router-dom'
import { ToastContainer } from './components/common/ToastContainer'
import { AuthProvider } from './contexts/AuthContext'
import { MeetingsProvider } from './contexts/MeetingsContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { ToastProvider } from './contexts/ToastContext'
import { AppRouter } from './routes/AppRouter'

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MeetingsProvider>
              <AppRouter />
              <ToastContainer />
            </MeetingsProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}

export default App
